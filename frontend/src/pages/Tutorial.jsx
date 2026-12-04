import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faArrowRight,
  faBolt,
  faBrain,
  faChevronDown,
  faCircleCheck,
  faCircleQuestion,
  faCloudArrowUp,
  faDatabase,
  faFileInvoice,
  faGaugeHigh,
  faGraduationCap,
  faLayerGroup,
  faPlay,
  faRobot,
  faRocket,
  faShieldHalved,
  faTriangleExclamation,
  faUserCheck,
} from '@fortawesome/free-solid-svg-icons'
import { faGithub } from '@fortawesome/free-brands-svg-icons'
import { TOOL_LIST } from '../utils/tools'

const QUICK_STEPS = [
  {
    image: '/images/tutorial/login.webp',
    alt: '로그인 화면 — 테스트 계정 선택 패널',
    title: '체험 계정으로 로그인',
    body: '회원가입 없이 바로 체험할 수 있습니다. 로그인 페이지의 테스트 계정 패널에서 "일반 사용자"를 클릭하면 계정 정보가 자동으로 입력되고 바로 로그인됩니다.',
    points: ['체험 계정: user@datapick.io (클릭 한 번으로 자동 입력)', 'Google · Naver · Kakao 소셜 로그인도 지원', '직접 회원가입하면 나만의 문서 공간 사용'],
  },
  {
    image: '/images/tutorial/documents.webp',
    alt: '문서 자동 입력 화면 — 업로드와 추출 결과 검수',
    title: '영수증 · 청구 메일 업로드',
    body: '문서 자동 입력 페이지에서 파일을 끌어다 놓거나 클릭해서 선택합니다. PDF 영수증, 사진(JPG/PNG), 청구 메일(EML/HTML), TXT까지 파일 1개당 최대 10MB를 올릴 수 있습니다.',
    points: ['드래그 앤 드롭 또는 클릭으로 업로드', 'PDF · JPG · PNG · EML · HTML · TXT 지원', '메일 본문을 직접 붙여넣을 수도 있습니다'],
  },
  {
    image: '/images/tutorial/erp_demo.webp',
    alt: 'ERP 전표 입력 화면 — 로봇이 입력한 값과 전표 목록',
    title: 'AI 추출 검수 → 로봇이 ERP 입력',
    body: 'AI가 거래처·금액·부가세·품목을 추출하면 검수 패널에서 확인·수정합니다. "ERP 자동 입력"을 실행하면 로봇(RPA)이 실제 브라우저로 ERP에 로그인해 사람처럼 값을 타이핑하고, 전표번호를 받아옵니다.',
    points: ['추출 결과는 사람이 검수·수정한 뒤 확정', '로봇이 ERP 화면에 직접 입력 — 전표번호로 확인', '엑셀 원장(.xlsx) 다운로드도 지원'],
  },
  {
    image: '/images/tutorial/dashboard.webp',
    alt: '대시보드 — 처리 현황과 통계 차트',
    title: '대시보드에서 결과 확인',
    body: '처리한 문서의 상태와 금액 통계, 월별 추이가 대시보드에 모입니다. 파싱 성공·실패 내역과 RPA 입력 결과를 한눈에 볼 수 있습니다.',
    points: ['문서 상태(파싱 완료/실패)와 금액 통계', '월별 처리 추이 차트', 'ERP 입력 결과와 전표번호 이력'],
  },
]

const PIPELINE = [
  { icon: faCloudArrowUp, label: '문서 업로드', desc: 'PDF · 사진 · 메일' },
  { icon: faBrain, label: 'AI 해석', desc: 'Gemini 구조화 추출' },
  { icon: faUserCheck, label: '사람 검수', desc: '수정 · 확정' },
  { icon: faRobot, label: 'RPA 입력', desc: '로봇이 ERP에 타이핑' },
  { icon: faFileInvoice, label: '전표 완성', desc: '전표번호 · 엑셀 원장' },
]

const TECH_HIGHLIGHTS = [
  {
    icon: faBrain,
    title: 'AI는 읽기만, 판정은 규칙 코드',
    body: 'Gemini가 문서를 구조화 데이터로 추출하면, 비교·점수·판정은 결정적 규칙 코드가 계산합니다. AI의 환각이 판정에 개입하지 않도록 역할을 분리한 설계입니다.',
  },
  {
    icon: faRobot,
    title: '실제 브라우저 RPA',
    body: 'Playwright가 실제 Chromium 브라우저를 조종해 ERP 로그인부터 전표 입력·저장·번호 확인까지 수행합니다. 셀렉터 맵을 JSON으로 외부화해 ERP 교체에 대응합니다.',
  },
  {
    icon: faRocket,
    title: 'GitHub Actions + Docker CI/CD',
    body: 'main 푸시 한 번에 테스트 → Docker 이미지 빌드(GHCR) → GCP VM과 AWS EC2에 SSH 동시 배포. same-origin 빌드로 하나의 이미지가 어느 도메인에서도 동작합니다.',
  },
  {
    icon: faShieldHalved,
    title: '보안 설계',
    body: 'ERP 자격증명 Fernet 암호화 저장, 관리자·테스트·일반 3단계 권한 모델, OAuth 3사 연동, 로그인 5회 실패 시 10분 차단, 감사 로그.',
  },
  {
    icon: faDatabase,
    title: '클라우드 네이티브 데이터',
    body: 'TiDB Cloud(분산 MySQL)에 사용자·문서·분석 결과를 저장하고, AI 도구는 원본 파일 없이 결과 JSON만 보관합니다. UTC 시각 처리까지 고려된 스키마.',
  },
  {
    icon: faLayerGroup,
    title: '풀스택 단일 저장소',
    body: 'React 19 + Vite + Tailwind v4 프런트엔드와 FastAPI 백엔드, RPA, 외부 데모 ERP까지 하나의 저장소. 백엔드 없이도 동작하는 Mock 모드로 프런트 단독 시연 가능.',
  },
]

const FAQS = [
  {
    q: '설치 없이 바로 써볼 수 있나요?',
    a: '네, 웹 서비스입니다. 로그인 페이지에서 테스트 계정을 클릭 한 번으로 로그인하면 모든 도구를 바로 체험할 수 있습니다. 각 AI 도구에는 "샘플로 바로 체험" 버튼도 준비되어 있습니다.',
  },
  {
    q: '제 실제 영수증·계약서를 올려도 되나요?',
    a: '공개 테스트 계정에는 실제 문서를 올리지 마세요. 같은 계정을 다른 사람도 볼 수 있습니다. 직접 회원가입하면 본인만 볼 수 있는 공간이 생기고, AI 도구는 원본 파일을 저장하지 않고 분석 결과만 보관합니다.',
  },
  {
    q: 'ERP 자동 입력이 가끔 느리거나 실패하는 이유는?',
    a: '시연 서버는 1GB 메모리의 무료 VM에서 동작합니다. 여러 명이 동시에 RPA를 실행하면 느려질 수 있으니 한 번에 한 명씩 실행해 주세요. 외부 ERP가 깨어나는 중일 때는 첫 실행이 조금 더 걸립니다.',
  },
  {
    q: 'AI가 틀리면 어떻게 되나요?',
    a: '문서 자동 입력은 AI 추출 후 사람이 검수·수정하는 단계가 반드시 있습니다. AI 도구 3종은 AI가 읽기만 하고 비교·판정은 규칙 코드가 계산하므로, 같은 입력에는 항상 같은 판정이 나옵니다.',
  },
  {
    q: '이 프로젝트의 코드를 볼 수 있나요?',
    a: 'GitHub에 전체 소스가 공개되어 있습니다. 프런트엔드·백엔드·RPA·CI/CD 파이프라인·배포 가이드까지 모두 포함되어 있으며, 푸시부터 양쪽 클라우드 배포까지의 Actions 로그도 확인할 수 있습니다.',
  },
]

function VideoSection() {
  const [playing, setPlaying] = useState(false)
  return (
    <section id="video" className="scroll-mt-24">
      <div className="card overflow-hidden p-0">
        {playing ? (
          <video className="aspect-video w-full bg-ink" src="/video/tutorial-highlight.mp4" controls autoPlay playsInline />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} className="group relative block aspect-video w-full" aria-label="데모 영상 재생">
            <img src="/video/tutorial-poster.png" alt="datapick 데모 영상 미리보기" className="size-full object-cover" loading="lazy" />
            <span className="absolute inset-0 flex items-center justify-center bg-ink/30 transition group-hover:bg-ink/40">
              <span className="flex size-20 items-center justify-center rounded-full bg-gold-500 text-2xl text-ink shadow-2xl transition group-hover:scale-110">
                <FontAwesomeIcon icon={faPlay} className="ml-1" />
              </span>
            </span>
          </button>
        )}
      </div>
      <p className="mt-3 text-center text-caption text-slate-500">
        3분 하이라이트 영상 — 문서 업로드부터 ERP 자동 입력까지 실제 동작을 녹화했습니다. 재생 버튼을 누를 때만 영상을 받아오므로 데이터를 아낄 수 있습니다.
      </p>
    </section>
  )
}

function StepCard({ step, index }) {
  const even = index % 2 === 0
  return (
    <div className={`flex flex-col gap-6 lg:items-center lg:gap-10 ${even ? 'lg:flex-row' : 'lg:flex-row-reverse'}`}>
      <div className="lg:w-1/2">
        <div className="card overflow-hidden p-0 shadow-lg shadow-ink/5">
          <img src={step.image} alt={step.alt} className="w-full" loading="lazy" />
        </div>
      </div>
      <div className="lg:w-1/2">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gold-500 font-heading text-lg font-bold text-ink">{index + 1}</span>
          <h3 className="text-heading font-bold text-ink">{step.title}</h3>
        </div>
        <p className="mt-4 text-body leading-relaxed text-slate-600">{step.body}</p>
        <ul className="mt-4 space-y-2">
          {step.points.map((point) => (
            <li key={point} className="flex items-start gap-2 text-sm text-slate-600">
              <FontAwesomeIcon icon={faCircleCheck} className="mt-0.5 shrink-0 text-emerald-600" />
              {point}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function Faq() {
  const [open, setOpen] = useState(0)
  return (
    <div className="space-y-3">
      {FAQS.map((faq, i) => (
        <div key={faq.q} className="card overflow-hidden p-0">
          <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left">
            <span className="flex items-center gap-3 font-semibold text-ink">
              <FontAwesomeIcon icon={faCircleQuestion} className="shrink-0 text-gold-600" />
              {faq.q}
            </span>
            <FontAwesomeIcon icon={faChevronDown} className={`shrink-0 text-slate-400 transition ${open === i ? 'rotate-180' : ''}`} />
          </button>
          {open === i && <p className="border-t border-slate-100 px-5 py-4 text-sm leading-relaxed text-slate-600">{faq.a}</p>}
        </div>
      ))}
    </div>
  )
}

export default function Tutorial() {
  return (
    <div className="space-y-20">
      {/* 히어로 */}
      <section className="text-center">
        <p className="eyebrow mb-3"><FontAwesomeIcon icon={faGraduationCap} /> 활용 가이드</p>
        <h1 className="text-display font-bold text-ink">처음이어도, 3분이면 충분합니다</h1>
        <p className="mx-auto mt-5 max-w-2xl text-body leading-relaxed text-slate-600">
          datapick은 영수증·계약서·견적서 같은 비정형 문서를 AI가 읽고, 로봇이 ERP에 입력하는 자동화 플랫폼입니다.
          설치 없이 체험 계정 하나로 모든 기능을 사용해 볼 수 있습니다.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link to="/login" className="btn-primary">
            <FontAwesomeIcon icon={faBolt} /> 지금 바로 체험하기
          </Link>
          <a href="#video" className="btn-secondary">
            <FontAwesomeIcon icon={faPlay} /> 데모 영상 보기
          </a>
        </div>
        <nav className="mt-8 flex flex-wrap items-center justify-center gap-2" aria-label="가이드 목차">
          {[
            ['#video', '데모 영상'],
            ['#quickstart', '3분 빠른 시작'],
            ['#tools', 'AI 도구 3종'],
            ['#how-it-works', '작동 원리'],
            ['#engineering', '기술 하이라이트'],
            ['#faq', 'FAQ'],
          ].map(([href, label]) => (
            <a key={href} href={href} className="rounded-full border border-ink/15 bg-white px-4 py-1.5 text-sm font-medium text-slate-600 transition hover:border-gold-500 hover:text-ink">
              {label}
            </a>
          ))}
        </nav>
      </section>

      <VideoSection />

      {/* 3분 빠른 시작 */}
      <section id="quickstart" className="scroll-mt-24">
        <div className="mb-10 text-center">
          <p className="eyebrow mb-2">Quick Start</p>
          <h2 className="text-title font-bold text-ink">3분 빠른 시작</h2>
          <p className="mx-auto mt-3 max-w-xl text-body text-slate-500">영수증 한 장이 ERP 전표가 되기까지, 네 단계면 끝납니다.</p>
        </div>
        <div className="space-y-14">
          {QUICK_STEPS.map((step, i) => (
            <StepCard key={step.title} step={step} index={i} />
          ))}
        </div>
      </section>

      {/* AI 도구 3종 */}
      <section id="tools" className="scroll-mt-24">
        <div className="mb-10 text-center">
          <p className="eyebrow mb-2">AI Tools</p>
          <h2 className="text-title font-bold text-ink">AI 도구 3종도 같은 방식으로</h2>
          <p className="mx-auto mt-3 max-w-xl text-body text-slate-500">
            문서 자동 입력 외에 세 가지 AI 도구를 제공합니다. 각 도구 페이지의 "샘플로 바로 체험" 버튼으로 파일 없이도 결과를 확인할 수 있습니다.
          </p>
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          {TOOL_LIST.map((tool) => (
            <div key={tool.id} className="card flex flex-col overflow-hidden p-0">
              <img src={`/images/tutorial/tool_${tool.id}.webp`} alt={`${tool.name} 화면`} className="aspect-[4/3] w-full object-cover object-top" loading="lazy" />
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center gap-2.5">
                  <span className={`flex size-9 items-center justify-center rounded-lg ${tool.accent.soft} ${tool.accent.icon}`}>
                    <FontAwesomeIcon icon={tool.icon} />
                  </span>
                  <h3 className="font-bold text-ink">{tool.name}</h3>
                </div>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-600">{tool.tagline}</p>
                <dl className="mt-4 space-y-1.5 text-xs text-slate-500">
                  <div className="flex gap-2"><dt className="shrink-0 font-semibold text-slate-600">입력</dt><dd>{tool.input}</dd></div>
                  <div className="flex gap-2"><dt className="shrink-0 font-semibold text-slate-600">출력</dt><dd>{tool.output}</dd></div>
                </dl>
                <Link to={tool.path} className="btn-secondary mt-5 w-full text-sm">
                  체험하기 <FontAwesomeIcon icon={faArrowRight} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 작동 원리 */}
      <section id="how-it-works" className="scroll-mt-24">
        <div className="card bg-ink p-8 text-white sm:p-10">
          <div className="mb-8 text-center">
            <p className="eyebrow mb-2 text-gold-400">How It Works</p>
            <h2 className="text-title font-bold">문서에서 전표까지, 다섯 단계 파이프라인</h2>
          </div>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {PIPELINE.map((step, i) => (
              <li key={step.label} className="relative rounded-2xl bg-white/5 p-5 text-center">
                <span className="absolute top-3 left-3 font-heading text-xs font-bold text-gold-500">{String(i + 1).padStart(2, '0')}</span>
                <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-gold-500/15 text-xl text-gold-400">
                  <FontAwesomeIcon icon={step.icon} />
                </span>
                <p className="mt-3 font-semibold">{step.label}</p>
                <p className="mt-1 text-xs text-slate-300">{step.desc}</p>
              </li>
            ))}
          </ol>
          <p className="mt-8 text-center text-sm leading-relaxed text-slate-300">
            AI가 모든 것을 결정하지 않습니다 — <strong className="text-gold-400">AI는 문서를 읽기만 하고, 입력값의 확정은 사람이, 판정은 규칙 코드가</strong> 담당합니다.
            이 역할 분리가 실무 자동화에서 신뢰를 만드는 핵심 설계입니다.
          </p>
        </div>
      </section>

      {/* 기술 하이라이트 */}
      <section id="engineering" className="scroll-mt-24">
        <div className="mb-10 text-center">
          <p className="eyebrow mb-2">Engineering</p>
          <h2 className="text-title font-bold text-ink">기술 하이라이트</h2>
          <p className="mx-auto mt-3 max-w-xl text-body text-slate-500">
            이 서비스는 프로토타입이 아니라 실제 배포 파이프라인 위에서 동작합니다. 화면 뒤에서 일어나는 일들입니다.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TECH_HIGHLIGHTS.map((item) => (
            <div key={item.title} className="card p-6">
              <span className="flex size-11 items-center justify-center rounded-xl bg-brand-50 text-lg text-brand-600">
                <FontAwesomeIcon icon={item.icon} />
              </span>
              <h3 className="mt-4 font-bold text-ink">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.body}</p>
            </div>
          ))}
        </div>
        <div className="card mt-6 flex flex-col items-center gap-4 border-gold-500/30 bg-gold-50 p-6 text-center sm:flex-row sm:text-left">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-ink text-xl text-gold-400">
            <FontAwesomeIcon icon={faGithub} />
          </span>
          <div className="flex-1">
            <h3 className="font-bold text-ink">전체 소스 코드와 배포 로그가 공개되어 있습니다</h3>
            <p className="mt-1 text-sm text-slate-600">
              저장소의 README와 docs/ 에 CI/CD 구축 가이드, 배포 파이프라인, 트러블슈팅 경험까지 문서화되어 있습니다.
            </p>
          </div>
          <a href="https://github.com/fsclass-n/datapick" target="_blank" rel="noreferrer" className="btn-primary shrink-0">
            GitHub 저장소 <FontAwesomeIcon icon={faArrowRight} />
          </a>
        </div>
      </section>

      {/* 주의사항 + FAQ */}
      <section id="faq" className="scroll-mt-24">
        <div className="mb-8 text-center">
          <p className="eyebrow mb-2">FAQ</p>
          <h2 className="text-title font-bold text-ink">자주 묻는 질문</h2>
        </div>
        <div className="card mb-6 flex items-start gap-3 border-amber-200 bg-amber-50 p-5">
          <FontAwesomeIcon icon={faTriangleExclamation} className="mt-0.5 shrink-0 text-amber-600" />
          <div className="text-sm leading-relaxed text-amber-900">
            <strong className="font-semibold">시연 서버 이용 안내</strong> — 이 서비스는 무료 티어 VM(메모리 1GB)에서 동작합니다.
            페이지 탐색과 AI 도구는 여러 명이 함께 써도 되지만, <strong>ERP 자동 입력(RPA)은 한 번에 한 명씩</strong> 실행해 주세요.
          </div>
        </div>
        <Faq />
      </section>

      {/* 마무리 CTA */}
      <section className="card bg-ink p-10 text-center text-white">
        <FontAwesomeIcon icon={faGaugeHigh} className="text-3xl text-gold-400" />
        <h2 className="mt-4 text-title font-bold">이제 직접 해볼 차례입니다</h2>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-slate-300">
          체험 계정으로 로그인하고 샘플 문서를 올려 보세요. 3분이면 영수증 한 장이 ERP 전표로 변하는 것을 확인할 수 있습니다.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link to="/login" className="btn-primary">
            <FontAwesomeIcon icon={faBolt} /> 체험 시작하기
          </Link>
          <Link to="/documents" className="btn-secondary border-white/20 bg-white/10 text-white hover:bg-white/20">
            문서 자동 입력으로 바로 가기
          </Link>
        </div>
      </section>
    </div>
  )
}
