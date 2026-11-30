from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import ADMIN_ROLES, require_admin
from ..models import Document, Payment, User
from ..schemas import PaymentOut, RoleIn, UserOut
from ..services import account, stats
from ..test_accounts import TEST_ACCOUNT_EMAILS

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])


@router.get("/users")
def list_users(q: str = "", role: str = "", db: Session = Depends(get_db)):
    query = select(User, func.count(Document.id)).outerjoin(Document).group_by(User.id).order_by(User.id)
    if q:
        like = f"%{q.lower()}%"
        query = query.where(or_(func.lower(User.email).like(like), func.lower(User.name).like(like)))
    if role in ("user", *ADMIN_ROLES):
        query = query.where(User.role == role)
    return [
        {**UserOut.model_validate(user).model_dump(mode="json"), "document_count": count}
        for user, count in db.execute(query).all()
    ]


@router.patch("/users/{user_id}/role", response_model=UserOut)
def change_role(user_id: int, body: RoleIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "사용자를 찾을 수 없습니다.")
    if user.id == admin.id and body.role != "admin":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "본인의 관리자 권한은 해제할 수 없습니다.")
    if user.email in TEST_ACCOUNT_EMAILS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "공개된 테스트 계정의 권한은 변경할 수 없습니다.")
    user.role = body.role
    db.commit()
    return user


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def expel_user(user_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """회원 강퇴: 대상 계정·문서·기록을 탈퇴와 동일하게 삭제한다."""
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "사용자를 찾을 수 없습니다.")
    if user.id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "본인 계정은 강퇴할 수 없습니다.")
    if user.email in TEST_ACCOUNT_EMAILS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "공개된 테스트 계정은 강퇴할 수 없습니다.")
    if user.role in ADMIN_ROLES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "관리자 계정은 권한을 먼저 해제한 뒤 강퇴할 수 있습니다.")
    account.delete_account(db, user)


@router.get("/stats")
def admin_stats(days: int = 14, db: Session = Depends(get_db)):
    return stats.compute(db, days=max(1, min(days, 90)))


class RejectIn(BaseModel):
    reason: str = ""


def _payment_or_404(db: Session, payment_id: int) -> Payment:
    payment = db.get(Payment, payment_id)
    if not payment:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "주문을 찾을 수 없습니다.")
    return payment


@router.get("/payments")
def list_payments(status_filter: str = "", db: Session = Depends(get_db)):
    """결제 주문 목록 — 무통장입금 대기 건 확인용."""
    query = (
        select(Payment, User.email)
        .join(User, User.id == Payment.user_id)
        .order_by(Payment.id.desc())
        .limit(200)
    )
    if status_filter:
        query = query.where(Payment.status == status_filter)
    return [
        {**PaymentOut.model_validate(p).model_dump(mode="json"), "user_email": email}
        for p, email in db.execute(query).all()
    ]


@router.post("/payments/{payment_id}/confirm", response_model=PaymentOut)
def confirm_payment(payment_id: int, db: Session = Depends(get_db)):
    """무통장입금 확인 — 입금 확인 버튼이 대상 요금제를 활성화한다."""
    payment = _payment_or_404(db, payment_id)
    if payment.status != "pending":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "대기 중인 주문만 확인할 수 있습니다.")
    user = db.get(User, payment.user_id)
    payment.status = "paid"
    user.plan = payment.plan
    db.commit()
    return payment


@router.post("/payments/{payment_id}/reject", response_model=PaymentOut)
def reject_payment(payment_id: int, body: RejectIn, db: Session = Depends(get_db)):
    payment = _payment_or_404(db, payment_id)
    if payment.status != "pending":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "대기 중인 주문만 거절할 수 있습니다.")
    payment.status = "rejected"
    payment.fail_reason = body.reason or "입금 내역을 확인할 수 없습니다."
    db.commit()
    return payment
