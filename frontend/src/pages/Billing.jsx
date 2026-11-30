import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faBuilding,
  faCheck,
  faCircleCheck,
  faCreditCard,
  faLink,
  faMoneyBillTransfer,
  faPlug,
  faPlugCircleCheck,
  faSpinner,
  faTrashCan,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Badge, LoadingBlock, PageHeader, Spinner } from '../components/ui'
import { dateTime, won } from '../utils/format'

const PLAN_ORDER = ['free', 'pro', 'business']
const ORDER_STATUS = {
  pending: { label: '입금 대기', tone: 'amber' },
  paid: { label: '결제 완료', tone: 'brand' },
  canceled: { label: '취소됨', tone: 'slate' },
  rejected: { label: '거절됨', tone: 'rose' },
  failed: { label: '실패', tone: 'rose' },
}
const METHOD_LABEL = { toss: '토스페이먼츠', bank: '무통장입금' }

// 토스페이먼츠 v1 SDK 를 필요할 때만 로드
function loadTossSdk() {
  if (window.TossPayments) return Promise.resolve(window.TossPayments)
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://js.tosspayments.com/v1'
    script.onload = () => resolve(window.TossPayments)
    script.onerror = () => reject(new Error('토스페이먼츠 SDK를 불러오지 못했습니다.'))
    document.head.appendChild(script)
  })
}

export default function Billing() {
  const { user, refreshUser } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [usage, setUsage] = useState(null)
  const [plans, setPlans] = useState([])
  const [orders, setOrders] = useState([])
  const [payConfig, setPayConfig] = useState(null)
  const [connection, setConnection] = useState(undefined)
  const [payTarget, setPayTarget] = useState(null) // {id, label, price}
  const [error, setError] = useState('')

  const load = () => {
    Promise.all([
      api('/api/billing/usage'),
      api('/api/billing/plans'),
      api('/api/billing/orders'),
      api('/api/billing/payment-config'),
      api('/api/erp/connection'),
    ])
      .then(([u, p, o, c, conn]) => {
        setUsage(u)
        setPlans(p.plans)
        setOrders(o)
        setPayConfig(c)
        setConnection(conn)
      })
      .catch((err) => setError(err.message))
  }
  useEffect(load, [])

  // 토스 결제창에서 successUrl 로 돌아온 경우 승인 처리
  useEffect(() => {
    const paymentKey = params.get('paymentKey')
    const orderId = params.get('orderId')
    const amount = Number(params.get('amount'))
    if (!paymentKey || !orderId) {
      if (params.get('code')) toast(`결제 실패: ${params.get('message') || '결제가 취소되었습니다.'}`, 'error')
      if (params.get('code')) setParams({}, { replace: true })
      return
    }
    api('/api/billing/orders/confirm-toss', { method: 'POST', body: { payment_key: paymentKey, order_id: orderId, amount } })
      .then(async (order) => {
        toast(`결제가 완료되었습니다 — ${order.plan.toUpperCase()} 요금제가 적용되었습니다.`, 'success')
        await refreshUser()
        load()
      })
      .catch((err) => toast(err.message, 'error'))
      .finally(() => setParams({}, { replace: true }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function cancelPlan() {
    try {
      const u = await api('/api/billing/cancel', { method: 'POST' })
      setUsage(u)
      await refreshUser()
      toast('Free 요금제로 변경되었습니다.', 'success')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  async function cancelOrder(orderId) {
    try {
      await api(`/api/billing/orders/${orderId}/cancel`, { method: 'POST' })
      load()
      toast('주문을 취소했습니다.', 'success')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  if (error) return <p className="card p-6 text-rose-600">{error}</p>
  if (!usage || connection === undefined || !payConfig) return <LoadingBlock />

  const pct = usage.docs_limit ? Math.min(100, Math.round((usage.docs_used / usage.docs_limit) * 100)) : 0

  return (
    <>
      <PageHeader
        eyebrow="Subscription"
        title="구독 · ERP 연동"
        description="요금제를 관리하고, 우리 회사 ERP 의 접속 정보를 등록해 자동 입력을 연결합니다."
      />

      <section className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <FontAwesomeIcon icon={faCreditCard} />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-800">
                현재 요금제 <span className="text-brand-700">{usage.plan_label}</span>
                {usage.price > 0 && <span className="text-slate-400"> · 월 {won(usage.price)}</span>}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                이번 달 문서 처리 {usage.docs_used}건 / {usage.docs_limit}건 (남음 {usage.docs_remaining}건)
              </p>
            </div>
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
          <div className={`h-full rounded-full transition-all ${pct >= 90 ? 'bg-rose-500' : 'bg-brand-500'}`} style={{ width: `${pct}%` }} />
        </div>
        {usage.docs_remaining === 0 && (
          <p className="mt-2 text-xs font-medium text-rose-600">이번 달 한도를 모두 사용했습니다. 상위 요금제로 업그레이드하세요.</p>
        )}
      </section>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {PLAN_ORDER.map((id) => {
          const plan = plans.find((p) => p.id === id)
          if (!plan) return null
          const current = usage.plan === id
          return (
            <section key={id} className={`card p-5 ${current ? 'ring-2 ring-brand-500' : ''}`}>
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">{plan.label}</h2>
                {current && <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">사용 중</span>}
              </div>
              <p className="mt-1 text-2xl font-black text-slate-900">
                {plan.price ? won(plan.price) : '무료'}
                {plan.price > 0 && <span className="text-sm font-medium text-slate-400"> /월</span>}
              </p>
              <ul className="mt-4 space-y-2">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-sm text-slate-600">
                    <FontAwesomeIcon icon={faCheck} className="text-xs text-brand-600" /> {f}
                  </li>
                ))}
              </ul>
              {id === 'free' ? (
                <button
                  type="button"
                  disabled={current}
                  onClick={cancelPlan}
                  className={`btn mt-5 w-full ${current ? 'btn-secondary opacity-50' : 'btn-secondary'}`}
                >
                  {current ? '현재 요금제' : 'Free로 변경'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={current}
                  onClick={() => setPayTarget({ id, label: plan.label, price: plan.price })}
                  className={`btn mt-5 w-full ${current ? 'btn-secondary opacity-50' : 'btn-primary'}`}
                >
                  {current ? '현재 요금제' : `${plan.label} 결제하기`}
                </button>
              )}
            </section>
          )
        })}
      </div>

      {orders.length > 0 && (
        <section className="card mt-6 overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-base font-semibold">결제 내역</h2>
          </div>
          <ul className="divide-y divide-slate-100">
            {orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <Badge tone={ORDER_STATUS[o.status]?.tone}>{ORDER_STATUS[o.status]?.label || o.status}</Badge>
                <span className="text-sm font-semibold text-slate-800">{o.plan.toUpperCase()}</span>
                <span className="text-sm text-slate-600">{won(o.amount)}</span>
                <span className="text-xs text-slate-500">{METHOD_LABEL[o.method] || o.method}{o.depositor_name ? ` · 입금자 ${o.depositor_name}` : ''}</span>
                <span className="ml-auto text-xs text-slate-400">{o.order_id} · {dateTime(o.created_at)}</span>
                {o.status === 'pending' && (
                  <button type="button" className="btn-ghost px-2 py-1 text-xs text-rose-600" onClick={() => cancelOrder(o.order_id)}>주문 취소</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card mt-6 p-5">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-gold-100 text-gold-600">
            <FontAwesomeIcon icon={faBuilding} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-900">우리 회사 ERP 연결</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              문서의 'ERP 자동 타이핑'이 이 계정으로 우리 회사 ERP 에 로그인해 전표를 입력합니다. 비밀번호는 암호화해 저장합니다.
            </p>
          </div>
        </div>
        {usage.erp_connection ? (
          <ErpConnectionCard connection={connection} onChange={(c) => setConnection(c)} />
        ) : (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
            ERP 연동은 <b>Pro 이상</b> 요금제에서 사용할 수 있습니다. 위에서 Pro 를 결제하면 이 화면에서 접속 정보를 등록할 수 있습니다.
          </p>
        )}
      </section>

      {payTarget && (
        <PaymentModal
          target={payTarget}
          user={user}
          config={payConfig}
          onClose={() => setPayTarget(null)}
          onOrdered={() => {
            setPayTarget(null)
            load()
          }}
        />
      )}
    </>
  )
}

function PaymentModal({ target, user, config, onClose, onOrdered }) {
  const toast = useToast()
  const [method, setMethod] = useState(config.toss_enabled ? 'toss' : 'bank')
  const [depositor, setDepositor] = useState(user.name || '')
  const [busy, setBusy] = useState(false)
  const [bankOrder, setBankOrder] = useState(null)

  async function pay() {
    setBusy(true)
    try {
      const order = await api('/api/billing/orders', {
        method: 'POST',
        body: { plan: target.id, method, depositor_name: method === 'bank' ? depositor : null },
      })
      if (method === 'bank') {
        setBankOrder(order)
        return
      }
      // 토스페이먼츠 결제창으로 이동 (성공 시 successUrl 로 리다이렉트 → Billing 에서 승인)
      const TossPayments = await loadTossSdk()
      const toss = TossPayments(config.toss_client_key)
      await toss.requestPayment('카드', {
        amount: order.amount,
        orderId: order.order_id,
        orderName: `DataPick ${target.label} 월 구독`,
        customerName: user.name,
        customerEmail: user.email,
        successUrl: `${window.location.origin}/billing`,
        failUrl: `${window.location.origin}/billing`,
      })
    } catch (err) {
      toast(err.message, 'error')
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="card w-full max-w-md p-6">
        <div className="flex items-start justify-between">
          <h3 className="text-lg font-bold text-slate-900">{target.label} 결제 — 월 {won(target.price)}</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600" aria-label="닫기">
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>

        {bankOrder ? (
          <div className="mt-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                <FontAwesomeIcon icon={faCircleCheck} /> 입금 신청이 접수되었습니다
              </p>
              <dl className="mt-3 space-y-1.5 text-sm text-slate-700">
                <div className="flex justify-between"><dt className="text-slate-500">입금 계좌</dt><dd className="font-semibold">{config.bank_account}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">입금액</dt><dd className="font-semibold">{won(bankOrder.amount)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">입금자명</dt><dd className="font-semibold">{bankOrder.depositor_name}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">주문번호</dt><dd className="font-mono text-xs">{bankOrder.order_id}</dd></div>
              </dl>
              <p className="mt-3 text-xs text-slate-500">관리자가 입금을 확인하면 요금제가 적용됩니다. 진행 상태는 결제 내역에서 확인할 수 있습니다.</p>
            </div>
            <button type="button" className="btn-primary mt-4 w-full" onClick={onOrdered}>확인</button>
          </div>
        ) : (
          <>
            <div className="mt-4 space-y-2">
              <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition ${method === 'toss' ? 'border-brand-500 bg-brand-50' : 'border-slate-200'}`}>
                <input type="radio" name="pay-method" checked={method === 'toss'} onChange={() => setMethod('toss')} disabled={!config.toss_enabled} />
                <FontAwesomeIcon icon={faCreditCard} className="text-brand-600" />
                <span className="font-semibold">토스페이먼츠 카드결제</span>
                {!config.toss_enabled && <span className="ml-auto text-xs text-slate-400">{config.toss_note || '테스트 키 미등록'}</span>}
              </label>
              <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition ${method === 'bank' ? 'border-brand-500 bg-brand-50' : 'border-slate-200'}`}>
                <input type="radio" name="pay-method" checked={method === 'bank'} onChange={() => setMethod('bank')} />
                <FontAwesomeIcon icon={faMoneyBillTransfer} className="text-brand-600" />
                <span className="font-semibold">무통장입금</span>
                <span className="ml-auto text-xs text-slate-400">관리자 입금 확인 후 적용</span>
              </label>
            </div>
            {method === 'bank' && (
              <div className="mt-4">
                <label className="label" htmlFor="depositor">입금자명</label>
                <input id="depositor" className="input" value={depositor} onChange={(e) => setDepositor(e.target.value)} placeholder="통장에 표시될 이름" />
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>취소</button>
              <button type="button" className="btn-primary" onClick={pay} disabled={busy || (method === 'bank' && !depositor.trim())}>
                {busy ? <Spinner /> : method === 'toss' ? `${won(target.price)} 결제` : '입금 신청'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function ErpConnectionCard({ connection, onChange }) {
  const toast = useToast()
  const [editing, setEditing] = useState(!connection)
  const [form, setForm] = useState({
    name: connection?.name || '우리 회사 ERP',
    erp_url: connection?.erp_url || '',
    login_url: connection?.login_url || '',
    username: connection?.username || '',
    password: '',
  })
  const [busy, setBusy] = useState('')
  const [testResult, setTestResult] = useState('')

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  async function save(e) {
    e.preventDefault()
    setBusy('save')
    try {
      const saved = await api('/api/erp/connection', {
        method: 'PUT',
        body: { ...form, login_url: form.login_url || null },
      })
      onChange(saved)
      setEditing(false)
      toast('ERP 연결 정보를 저장했습니다.', 'success')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy('')
    }
  }

  async function test() {
    setBusy('test')
    setTestResult('')
    try {
      const res = await api('/api/erp/connection/test', { method: 'POST' })
      setTestResult(res.detail)
    } catch (err) {
      setTestResult(`실패: ${err.message}`)
    } finally {
      setBusy('')
    }
  }

  async function remove() {
    if (!confirm('저장된 ERP 연결 정보를 삭제할까요?')) return
    await api('/api/erp/connection', { method: 'DELETE' })
    onChange(null)
    setEditing(true)
    toast('ERP 연결을 삭제했습니다.', 'success')
  }

  if (!editing && connection) {
    return (
      <div className="mt-4">
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <FontAwesomeIcon icon={faPlugCircleCheck} className="text-emerald-600" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-800">{connection.name}</p>
            <p className="truncate text-xs text-slate-500">
              {connection.erp_url} · 계정 {connection.username} · 최종 수정 {dateTime(connection.updated_at)}
            </p>
          </div>
          <button type="button" className="btn-secondary text-xs" onClick={test} disabled={busy === 'test'}>
            {busy === 'test' ? <FontAwesomeIcon icon={faSpinner} spin /> : <><FontAwesomeIcon icon={faPlug} /> 연결 테스트</>}
          </button>
          <button type="button" className="btn-ghost text-xs" onClick={() => setEditing(true)}>수정</button>
          <button type="button" className="btn-ghost text-xs text-rose-600" onClick={remove}>
            <FontAwesomeIcon icon={faTrashCan} /> 삭제
          </button>
        </div>
        {testResult && (
          <p className={`mt-2 flex items-center gap-2 text-sm ${testResult.startsWith('실패') ? 'text-rose-600' : 'text-emerald-700'}`}>
            <FontAwesomeIcon icon={faCircleCheck} /> {testResult}
          </p>
        )}
      </div>
    )
  }

  return (
    <form onSubmit={save} className="mt-4 grid gap-4 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor="erp-name">연결 이름</label>
        <input id="erp-name" className="input" value={form.name} onChange={set('name')} />
      </div>
      <div>
        <label className="label" htmlFor="erp-user">ERP 아이디</label>
        <input id="erp-user" className="input" value={form.username} onChange={set('username')} required autoComplete="off" />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="erp-url">ERP 주소</label>
        <input id="erp-url" className="input" value={form.erp_url} onChange={set('erp_url')} required placeholder="https://datapick-erp.onrender.com/" />
        <p className="mt-1 text-xs text-slate-400">전표 입력 화면 주소. 로그인 주소는 비우면 자동으로 /login 을 사용합니다.</p>
      </div>
      <div>
        <label className="label" htmlFor="erp-login-url">로그인 주소 (선택)</label>
        <input id="erp-login-url" className="input" value={form.login_url} onChange={set('login_url')} placeholder="https://.../login" />
      </div>
      <div>
        <label className="label" htmlFor="erp-pw">ERP 비밀번호</label>
        <input id="erp-pw" type="password" className="input" value={form.password} onChange={set('password')} required autoComplete="new-password" />
      </div>
      <div className="flex items-center gap-2 sm:col-span-2">
        <button type="submit" className="btn-primary" disabled={busy === 'save'}>
          {busy === 'save' ? <Spinner /> : <><FontAwesomeIcon icon={faLink} /> 연결 저장</>}
        </button>
        {connection && <button type="button" className="btn-ghost" onClick={() => setEditing(false)}>취소</button>}
      </div>
    </form>
  )
}
