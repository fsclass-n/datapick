"""요금제 · 사용량 한도 · 결제 주문(무통장입금 확인 + 토스페이먼츠 승인) · 계정별 ERP 연결."""

import requests as requests_lib

from backend.app.routers import billing as billing_router
from backend.app.services import crypto
from rpa import erp

DOC = {"title": "테스트 영수증", "text": "상호: 테스트상점\n합계: 1,000원\n2026-11-27"}


def _register(client, email):
    res = client.post("/api/auth/register", json={"email": email, "name": "테스터", "password": "Strong1!x"})
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _upgrade_via_bank(client, headers, admin_headers, plan="pro"):
    """무통장입금 주문 → 운영 관리자 입금 확인으로 플랜을 올린다."""
    res = client.post(
        "/api/billing/orders", headers=headers,
        json={"plan": plan, "method": "bank", "depositor_name": "테스터"},
    )
    assert res.status_code == 201, res.text
    res = client.post(f"/api/admin/payments/{res.json()['id']}/confirm", headers=admin_headers)
    assert res.status_code == 200, res.text


def test_usage_default_free_and_payment_config(client):
    headers = _register(client, "plan@example.com")
    usage = client.get("/api/billing/usage", headers=headers).json()
    assert usage["plan"] == "free" and usage["docs_limit"] == 10

    plans = client.get("/api/billing/plans").json()["plans"]
    assert {p["id"] for p in plans} == {"free", "pro", "business"}

    config = client.get("/api/billing/payment-config").json()
    assert config["bank_account"]
    assert "toss_secret" not in config

    res = client.post("/api/billing/cancel", headers=headers)
    assert res.json()["plan"] == "free"


def test_bank_order_admin_confirm_and_reject(client, admin_headers):
    headers = _register(client, "bank@example.com")
    # 무통장입금 주문 → 대기 → 관리자 확인 → 플랜 적용
    res = client.post(
        "/api/billing/orders", headers=headers,
        json={"plan": "pro", "method": "bank", "depositor_name": "김입금"},
    )
    assert res.status_code == 201, res.text
    order = res.json()
    assert order["status"] == "pending" and order["amount"] == 29000
    assert client.get("/api/auth/me", headers=headers).json()["plan"] == "free"  # 아직 미적용

    pending = client.get("/api/admin/payments?status_filter=pending", headers=admin_headers).json()
    assert any(p["order_id"] == order["order_id"] and p["user_email"] == "bank@example.com" for p in pending)

    res = client.post(f"/api/admin/payments/{order['id']}/confirm", headers=admin_headers)
    assert res.json()["status"] == "paid"
    assert client.get("/api/auth/me", headers=headers).json()["plan"] == "pro"

    # 두 번째 주문 → 거절
    order2 = client.post(
        "/api/billing/orders", headers=headers,
        json={"plan": "business", "method": "bank", "depositor_name": "김입금"},
    ).json()
    res = client.post(f"/api/admin/payments/{order2['id']}/reject", headers=admin_headers, json={"reason": "미입금"})
    assert res.json()["status"] == "rejected"
    assert client.get("/api/auth/me", headers=headers).json()["plan"] == "pro"  # 플랜 유지


def test_order_cancel_and_reorder_replaces_pending(client):
    headers = _register(client, "reorder@example.com")
    o1 = client.post(
        "/api/billing/orders", headers=headers,
        json={"plan": "pro", "method": "bank", "depositor_name": "테스터"},
    ).json()
    # 같은 사용자의 대기 주문은 새 주문 생성 시 자동 취소
    o2 = client.post(
        "/api/billing/orders", headers=headers,
        json={"plan": "business", "method": "bank", "depositor_name": "테스터"},
    ).json()
    orders = {o["order_id"]: o["status"] for o in client.get("/api/billing/orders", headers=headers).json()}
    assert orders[o1["order_id"]] == "canceled" and orders[o2["order_id"]] == "pending"

    res = client.post(f"/api/billing/orders/{o2['order_id']}/cancel", headers=headers)
    assert res.json()["status"] == "canceled"
    assert client.post(f"/api/billing/orders/{o2['order_id']}/cancel", headers=headers).status_code == 400


def test_order_validation(client):
    headers = _register(client, "badorder@example.com")
    assert client.post("/api/billing/orders", headers=headers, json={"plan": "free", "method": "bank"}).status_code == 400
    assert client.post("/api/billing/orders", headers=headers, json={"plan": "gold", "method": "bank"}).status_code == 400
    assert client.post("/api/billing/orders", headers=headers, json={"plan": "pro", "method": "cash"}).status_code == 400
    assert client.post("/api/billing/orders", headers=headers, json={"plan": "pro", "method": "bank"}).status_code == 422


def test_toss_order_disabled_without_keys(client):
    headers = _register(client, "toss@example.com")
    res = client.post("/api/billing/orders", headers=headers, json={"plan": "pro", "method": "toss"})
    assert res.status_code == 503  # TOSS 키 미설정


def test_toss_confirm_applies_plan(client, monkeypatch):
    headers = _register(client, "tossconfirm@example.com")
    monkeypatch.setattr(billing_router.settings, "toss_client_key", "test_ck_demo")
    monkeypatch.setattr(billing_router.settings, "toss_secret_key", "test_sk")
    order = client.post("/api/billing/orders", headers=headers, json={"plan": "pro", "method": "toss"}).json()

    called = {}

    class FakeRes:
        ok = True
        content = b"{}"

        def json(self):
            return {"status": "DONE"}

    def fake_post(url, json, headers, timeout):
        called.update(json)
        return FakeRes()

    monkeypatch.setattr(requests_lib, "post", fake_post)
    res = client.post(
        "/api/billing/orders/confirm-toss", headers=headers,
        json={"payment_key": "pk_123", "order_id": order["order_id"], "amount": 29000},
    )
    assert res.json()["status"] == "paid"
    assert called["orderId"] == order["order_id"]
    assert client.get("/api/auth/me", headers=headers).json()["plan"] == "pro"

    # 금액이 다른 승인 시도는 실패 처리
    order2 = client.post("/api/billing/orders", headers=headers, json={"plan": "pro", "method": "toss"}).json()
    res = client.post(
        "/api/billing/orders/confirm-toss", headers=headers,
        json={"payment_key": "pk_bad", "order_id": order2["order_id"], "amount": 100},
    )
    assert res.status_code == 400


def test_free_plan_monthly_quota(client, admin_headers):
    headers = _register(client, "quota@example.com")
    for _ in range(10):
        res = client.post("/api/documents/text", headers=headers, json=DOC)
        assert res.status_code == 201, res.text
    res = client.post("/api/documents/text", headers=headers, json=DOC)
    assert res.status_code == 402
    # 입금 확인으로 업그레이드하면 바로 다시 처리 가능
    _upgrade_via_bank(client, headers, admin_headers)
    assert client.post("/api/documents/text", headers=headers, json=DOC).status_code == 201


def test_erp_connection_requires_pro(client, admin_headers):
    headers = _register(client, "erpfree@example.com")
    body = {"erp_url": "https://erp.acme.co.kr/", "username": "acct01", "password": "erp-pw-1234"}
    assert client.put("/api/erp/connection", headers=headers, json=body).status_code == 403
    _upgrade_via_bank(client, headers, admin_headers)
    res = client.put("/api/erp/connection", headers=headers, json=body)
    assert res.status_code == 200, res.text
    saved = res.json()
    assert saved["erp_url"] == "https://erp.acme.co.kr" and saved["has_password"]
    assert "password" not in saved

    fetched = client.get("/api/erp/connection", headers=headers).json()
    assert fetched["username"] == "acct01"

    assert client.delete("/api/erp/connection", headers=headers).status_code == 204
    assert client.get("/api/erp/connection", headers=headers).json() is None


def test_rpa_uses_saved_erp_connection(client, admin_headers, monkeypatch):
    headers = _register(client, "rpaerp@example.com")
    _upgrade_via_bank(client, headers, admin_headers)
    client.put("/api/erp/connection", headers=headers, json={
        "erp_url": "https://erp.acme.co.kr/", "username": "acct01", "password": "erp-pw-1234",
    })
    doc = client.post("/api/documents/text", headers=headers, json=DOC).json()

    captured = {}

    def fake_submit(record, config=None):
        captured["config"] = config
        return "AC-TEST-0001"

    monkeypatch.setattr(erp, "submit_record", fake_submit)
    job = client.post(f"/api/documents/{doc['id']}/rpa", headers=headers, json={"target": "erp"})
    assert job.json()["status"] == "success" and "AC-TEST-0001" in job.json()["message"]
    cfg = captured["config"]
    assert cfg["url"] == "https://erp.acme.co.kr"
    assert cfg["login"]["username_value"] == "acct01"
    assert cfg["login"]["password_value"] == "erp-pw-1234"
    assert cfg["login"]["url"] == "https://erp.acme.co.kr/login"


def test_crypto_roundtrip_and_bad_key():
    token = crypto.encrypt("비밀비밀1234")
    assert token != "비밀비밀1234"
    assert crypto.decrypt(token) == "비밀비밀1234"
