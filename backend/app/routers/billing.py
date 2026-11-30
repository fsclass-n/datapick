"""요금제 · 사용량 · 결제 주문.

결제 수단:
- `toss` : 토스페이먼츠(테스트 키) — 프런트 SDK 결제창 → success URL 로 리다이렉트
          → POST /orders/confirm-toss 가 승인 API 로 최종 확정
- `bank` : 무통장입금 — 주문만 만들고 관리자가 입금 확인(/api/admin/payments)하면 플랜 적용
"""

import base64
import secrets
from datetime import datetime, timezone

import requests
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..models import Payment, User
from ..schemas import PaymentOut, UsageOut
from ..services import billing

router = APIRouter(prefix="/api/billing", tags=["billing"])

TOSS_CONFIRM_URL = "https://api.tosspayments.com/v1/payments/confirm"
VALID_METHODS = {"toss", "bank"}
ACTIVE_STATUSES = {"pending", "paid"}


class OrderIn(BaseModel):
    plan: str
    method: str
    depositor_name: str | None = Field(default=None, max_length=100)


class TossConfirmIn(BaseModel):
    payment_key: str
    order_id: str
    amount: int


def _new_order_id() -> str:
    return f"DP-{datetime.now(timezone.utc):%Y%m%d}-{secrets.token_hex(4).upper()}"


def _apply_paid(db: Session, payment: Payment, user: User) -> None:
    payment.status = "paid"
    user.plan = payment.plan


@router.get("/plans")
def list_plans():
    return {"plans": [{"id": key, **plan} for key, plan in billing.PLANS.items()]}


@router.get("/usage", response_model=UsageOut)
def usage(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return billing.usage_info(db, user)


def _toss_client_key_valid(key: str) -> bool:
    """v1 결제창은 API 개별연동 클라이언트 키(test_ck_/ck_)만 쓴다 — 결제위젯 키(test_gck_)와 다르다."""
    return key.startswith("test_ck_") or key.startswith("ck_")


@router.get("/payment-config")
def payment_config():
    """프런트 결제창 설정 — 클라이언트 키는 공개값, 시크릿은 내보내지 않는다."""
    keys = bool(settings.toss_client_key and settings.toss_secret_key)
    valid = keys and _toss_client_key_valid(settings.toss_client_key)
    return {
        "toss_enabled": keys and valid,
        "toss_client_key": settings.toss_client_key or None,
        "toss_note": None if not keys or valid else "TOSS_CLIENT_KEY 가 결제위젯 키(gck_) 입니다. API 개별연동 클라이언트 키(ck_)를 등록하세요.",
        "bank_account": settings.bank_account,
    }


@router.get("/orders", response_model=list[PaymentOut])
def list_orders(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(
        select(Payment).where(Payment.user_id == user.id).order_by(Payment.id.desc()).limit(50)
    ).all()


@router.post("/orders", response_model=PaymentOut, status_code=status.HTTP_201_CREATED)
def create_order(body: OrderIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.plan not in billing.PLANS or body.plan == billing.DEFAULT_PLAN:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "유료 요금제만 주문할 수 있습니다.")
    if body.method not in VALID_METHODS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "지원하지 않는 결제 수단입니다.")
    if body.method == "toss" and not (settings.toss_client_key and settings.toss_secret_key):
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "토스페이먼츠 키가 설정되지 않았습니다.")
    if body.method == "toss" and not _toss_client_key_valid(settings.toss_client_key):
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "토스페이먼츠 API 개별연동 클라이언트 키(test_ck_)가 필요합니다. 결제위젯 키(test_gck_)는 지원하지 않습니다.",
        )
    if body.method == "bank" and not body.depositor_name:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "입금자명을 입력해 주세요.")

    # 대기 중인 이전 주문은 새 주문으로 대체
    for old in db.scalars(select(Payment).where(Payment.user_id == user.id, Payment.status == "pending")):
        old.status = "canceled"

    payment = Payment(
        user_id=user.id,
        order_id=_new_order_id(),
        plan=body.plan,
        amount=billing.PLANS[body.plan]["price"],
        method=body.method,
        depositor_name=body.depositor_name,
    )
    db.add(payment)
    db.commit()
    return payment


@router.post("/orders/confirm-toss", response_model=PaymentOut)
def confirm_toss(body: TossConfirmIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """토스 결제창 성공 리다이렉트 후 승인 API 로 최종 확정한다."""
    payment = db.scalar(
        select(Payment).where(Payment.order_id == body.order_id, Payment.user_id == user.id)
    )
    if not payment or payment.method != "toss":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "주문을 찾을 수 없습니다.")
    if payment.status == "paid":
        return payment
    if body.amount != payment.amount:
        payment.status, payment.fail_reason = "failed", "결제 금액이 주문 금액과 다릅니다."
        db.commit()
        raise HTTPException(status.HTTP_400_BAD_REQUEST, payment.fail_reason)

    auth = base64.b64encode(f"{settings.toss_secret_key}:".encode()).decode()
    try:
        res = requests.post(
            TOSS_CONFIRM_URL,
            json={"paymentKey": body.payment_key, "orderId": body.order_id, "amount": body.amount},
            headers={"Authorization": f"Basic {auth}"},
            timeout=15,
        )
    except requests.RequestException as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"토스페이먼츠 승인 요청 실패: {exc}") from exc
    if not res.ok:
        detail = res.json().get("message", res.text) if res.content else f"HTTP {res.status_code}"
        payment.status, payment.fail_reason = "failed", f"토스 승인 거절: {detail}"
        db.commit()
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, payment.fail_reason)

    payment.payment_key = body.payment_key
    _apply_paid(db, payment, user)
    db.commit()
    return payment


@router.post("/orders/{order_id}/cancel", response_model=PaymentOut)
def cancel_order(order_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    payment = db.scalar(
        select(Payment).where(Payment.order_id == order_id, Payment.user_id == user.id)
    )
    if not payment:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "주문을 찾을 수 없습니다.")
    if payment.status != "pending":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "대기 중인 주문만 취소할 수 있습니다.")
    payment.status = "canceled"
    db.commit()
    return payment


@router.post("/cancel", response_model=UsageOut)
def cancel(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.plan = billing.DEFAULT_PLAN
    db.commit()
    return billing.usage_info(db, user)
