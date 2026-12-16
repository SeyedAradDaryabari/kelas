
import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Video, Plus, DoorOpen, BookOpen, Users, Copy, Check,
  Mic, MicOff, Camera, CameraOff, PhoneOff, ShieldCheck,
  Crown, Menu, X, LogOut, Monitor, AlertCircle
} from 'lucide-react'
import { supabase } from './supabase'

const JITSI_DOMAIN = 'meet.jit.si'
const randomCode = () => Math.random().toString(36).slice(2, 8).toUpperCase()

export default function App() {
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authMode, setAuthMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [authMessage, setAuthMessage] = useState('')
  const [authBusy, setAuthBusy] = useState(false)

  const [roomInput, setRoomInput] = useState('')
  const [meeting, setMeeting] = useState(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [copied, setCopied] = useState(false)
  const [participants, setParticipants] = useState([])
  const [micOn, setMicOn] = useState(true)
  const [cameraOn, setCameraOn] = useState(true)
  const [joining, setJoining] = useState(false)

  const apiRef = useRef(null)
  const containerRef = useRef(null)

  const user = session?.user
  const profileName =
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'کاربر'

  const inviteUrl = useMemo(() => {
    if (!meeting) return ''
    return `${location.origin}${location.pathname}?room=${encodeURIComponent(meeting.room)}`
  }, [meeting])

  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(({ data, error }) => {
      if (mounted) {
        if (error) setAuthError('دریافت اطلاعات حساب ناموفق بود.')
        setSession(data?.session ?? null)
        setAuthLoading(false)
      }
    })

    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
      setAuthLoading(false)
    })

    return () => {
      mounted = false
      data.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3500)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const room = new URLSearchParams(location.search).get('room')
    if (room) setRoomInput(room)
  }, [])

  function translateAuthError(error) {
    const message = error?.message?.toLowerCase() || ''

    if (message.includes('invalid login credentials'))
      return 'ایمیل یا رمز عبور اشتباه است.'
    if (message.includes('already registered'))
      return 'این ایمیل قبلاً ثبت‌نام کرده است.'
    if (message.includes('password'))
      return 'رمز عبور باید حداقل ۶ کاراکتر باشد.'
    if (message.includes('not confirmed'))
      return 'ابتدا ایمیل خود را تأیید کنید.'
    if (message.includes('rate limit'))
      return 'تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.'

    return 'خطایی رخ داد. لطفاً دوباره تلاش کنید.'
  }

  async function handleAuth(e) {
    e.preventDefault()
    setAuthError('')
    setAuthMessage('')
    setAuthBusy(true)

    try {
      if (authMode === 'signup') {
        if (name.trim().length < 2) {
          setAuthError('نام خود را وارد کنید.')
          return
        }

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: 'https://seyedaraddaryabari.github.io/kelas/',
            data: { full_name: name.trim() }
          }
        })

        if (error) throw error

        if (!data.session) {
          setAuthMessage('حساب ساخته شد. ایمیل خود را برای تأیید بررسی کنید.')
        } else {
          setAuthMessage('ثبت‌نام با موفقیت انجام شد.')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        })

        if (error) throw error
      }
    } catch (error) {
      setAuthError(translateAuthError(error))
    } finally {
      setAuthBusy(false)
    }
  }

  async function forgotPassword() {
    setAuthError('')
    setAuthMessage('')

    if (!email.trim()) {
      setAuthError('ابتدا ایمیل خود را وارد کنید.')
      return
    }

    setAuthBusy(true)

    const { error } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      {
        redirectTo: 'https://seyedaraddaryabari.github.io/kelas/'
      }
    )

    if (error) setAuthError(translateAuthError(error))
    else setAuthMessage('لینک بازیابی رمز عبور برای ایمیل شما ارسال شد.')

    setAuthBusy(false)
  }

  async function signOut() {
    await supabase.auth.signOut()
    setMeeting(null)
    setParticipants([])
  }

  function createMeeting() {
    const room = `Kelas-${randomCode()}-${randomCode()}`
    sessionStorage.setItem(`kelas-host-${room}`, 'teacher')
    setMeeting({ room, role: 'teacher' })
    setJoining(true)
    setMenuOpen(false)
  }

  function joinMeeting() {
    const room = roomInput.trim().replace(/[^a-zA-Z0-9_-]/g, '')

    if (room.length < 4) {
      setNotice('کد کلاس معتبر نیست.')
      return
    }

    const isTeacher = sessionStorage.getItem(`kelas-host-${room}`) === 'teacher'

    setMeeting({
      room,
      role: isTeacher ? 'teacher' : 'student'
    })

    setJoining(true)
    setMenuOpen(false)
  }

  useEffect(() => {
    if (!meeting || !containerRef.current) return

    let cancelled = false
    let api

    function refreshParticipants() {
      if (!apiRef.current) return
      try {
        setParticipants(apiRef.current.getParticipantsInfo() || [])
      } catch {}
    }

    function load() {
      if (cancelled || !window.JitsiMeetExternalAPI || !containerRef.current) return

      containerRef.current.innerHTML = ''

      api = new window.JitsiMeetExternalAPI(JITSI_DOMAIN, {
        roomName: meeting.room,
        parentNode: containerRef.current,
        width: '100%',
        height: '100%',
        lang: 'fa',
        userInfo: { displayName: profileName },
        configOverwrite: {
          defaultLanguage: 'fa',
          startWithAudioMuted: false,
          startWithVideoMuted: false,
          prejoinPageEnabled: true,
          disableDeepLinking: true,
          enableWelcomePage: false,
          toolbarButtons: [
            'microphone', 'camera', 'desktop', 'chat',
            'raisehand', 'participants-pane', 'tileview',
            'hangup', 'fullscreen'
          ]
        },
        interfaceConfigOverwrite: {
          SHOW_JITSI_WATERMARK: false,
          SHOW_WATERMARK_FOR_GUESTS: false,
          DEFAULT_BACKGROUND: '#111827',
          MOBILE_APP_PROMO: false
        }
      })

      apiRef.current = api

      api.addEventListener('videoConferenceJoined', () => {
        setJoining(false)
        setNotice('با موفقیت وارد کلاس شدید.')
        refreshParticipants()
      })

      api.addEventListener('participantJoined', refreshParticipants)
      api.addEventListener('participantLeft', refreshParticipants)
      api.addEventListener('audioMuteStatusChanged', e => setMicOn(!e.muted))
      api.addEventListener('videoMuteStatusChanged', e => setCameraOn(!e.muted))
      api.addEventListener('readyToClose', leaveMeeting)
    }

    if (window.JitsiMeetExternalAPI) {
      load()
    } else {
      const existing = document.querySelector('script[data-jitsi-api]')

      if (existing) {
        existing.addEventListener('load', load, { once: true })
      } else {
        const script = document.createElement('script')
        script.src = `https://${JITSI_DOMAIN}/external_api.js`
        script.async = true
        script.dataset.jitsiApi = 'true'
        script.onload = load
        script.onerror = () => setNotice('اتصال به سرویس کلاس ناموفق بود.')
        document.body.appendChild(script)
      }
    }

    return () => {
      cancelled = true
      try { api?.dispose() } catch {}
      apiRef.current = null
    }
  }, [meeting?.room])

  function leaveMeeting() {
    try { apiRef.current?.executeCommand('hangup') } catch {}
    try { apiRef.current?.dispose() } catch {}

    apiRef.current = null
    setMeeting(null)
    setParticipants([])
    setJoining(false)
    history.replaceState({}, '', location.pathname)
  }

  function toggleMic() {
    apiRef.current?.executeCommand('toggleAudio')
  }

  function toggleCamera() {
    apiRef.current?.executeCommand('toggleVideo')
  }

  function muteEveryone() {
    apiRef.current?.executeCommand('muteEveryone')
    setNotice('درخواست قطع صدای همه ارسال شد.')
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setNotice('کپی ناموفق بود. لینک را از نوار آدرس کپی کنید.')
    }
  }

  function kick(id) {
    apiRef.current?.executeCommand('kickParticipant', id)
  }

  if (authLoading) {
    return <main className="welcome-screen" dir="rtl">
      <div className="auth-card">در حال بارگذاری...</div>
    </main>
  }

  if (!user) {
    return (
      <main className="welcome-screen" dir="rtl">
        <div className="welcome-card auth-card">
          <div className="brand-mark"><BookOpen size={25}/></div>
          <p className="eyebrow">کلاس آنلاین شما</p>
          <h1>به <span>کلاس</span> خوش آمدید</h1>
          <p className="muted">برای ورود به کلاس‌های آنلاین خود وارد حساب شوید.</p>

          <div className="auth-tabs">
            <button
              className={authMode === 'login' ? 'selected' : ''}
              onClick={() => { setAuthMode('login'); setAuthError(''); setAuthMessage('') }}
            >ورود</button>
            <button
              className={authMode === 'signup' ? 'selected' : ''}
              onClick={() => { setAuthMode('signup'); setAuthError(''); setAuthMessage('') }}
            >ثبت‌نام</button>
          </div>

          <form onSubmit={handleAuth}>
            {authMode === 'signup' && (
              <>
                <label htmlFor="fullName">نام و نام خانوادگی</label>
                <input
                  id="fullName"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="نام شما"
                  required
                />
              </>
            )}

            <label htmlFor="email">ایمیل</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="example@email.com"
              autoComplete="email"
              required
            />

            <label htmlFor="password">رمز عبور</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="حداقل ۶ کاراکتر"
              autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
              minLength={6}
              required
            />

            <button className="primary full auth-submit" disabled={authBusy}>
              {authBusy ? 'لطفاً صبر کنید...' : authMode === 'login' ? 'ورود به حساب' : 'ساخت حساب'}
            </button>
          </form>

          {authMode === 'login' && (
            <button className="forgot-button" onClick={forgotPassword} disabled={authBusy}>
              رمز عبورم را فراموش کرده‌ام
            </button>
          )}

          {authError && <p className="auth-error">{authError}</p>}
          {authMessage && <p className="auth-success">{authMessage}</p>}

          <p className="tiny">ورود و ثبت‌نام با ایمیل و رمز عبور انجام می‌شود.</p>
        </div>
      </main>
    )
  }

  return (
    <div className="app-shell" dir="rtl">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><BookOpen size={21}/></div>
          <span>کلاس</span>
          <button className="icon-btn mobile-close" onClick={() => setMenuOpen(false)}><X/></button>
        </div>

        <div className="nav-label">فضای کار</div>
        <button className={`nav-item ${!meeting ? 'active' : ''}`} onClick={() => { setMeeting(null); setMenuOpen(false) }}>
          <Monitor size={18}/> پیشخوان
        </button>
        <button className="nav-item" onClick={() => { setNotice('این بخش به‌زودی اضافه می‌شود.'); setMenuOpen(false) }}>
          <BookOpen size={18}/> کلاس‌های من
        </button>

        <div className="sidebar-bottom">
          <div className="profile-chip">
            <div className="avatar">{profileName[0]}</div>
            <div><strong>{profileName}</strong><small>حساب کاربری</small></div>
            <button className="signout-button" onClick={signOut} title="خروج از حساب"><LogOut size={17}/></button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-btn mobile-menu" onClick={() => setMenuOpen(true)}><Menu/></button>
          <div className="breadcrumb">فضای کار <span>/</span> {meeting ? 'کلاس آنلاین' : 'پیشخوان'}</div>
          <div className="top-user"><span className="online-dot"/> آنلاین <div className="avatar small">{profileName[0]}</div></div>
        </header>

        {!meeting ? (
          <section className="dashboard">
            <div className="hero">
              <div className="hero-copy">
                <div className="eyebrow light">کلاس آنلاین • آموزش تصویری</div>
                <h1>خوش آمدی،<br/>{profileName.split(' ')[0]}!</h1>
                <p>کلاس بعدی شما فقط با یک کلیک شروع می‌شود.</p>
                <div className="hero-actions">
                  <button className="primary" onClick={createMeeting}><Plus size={18}/> ایجاد کلاس</button>
                  <button className="secondary" onClick={() => document.getElementById('join-code')?.focus()}><DoorOpen size={18}/> پیوستن به کلاس</button>
                </div>
              </div>
              <div className="hero-art">
                <div className="art-circle"><Video size={58}/></div>
                <div className="art-dot one"/>
                <div className="art-dot two"/>
                <div className="art-card"><span className="pulse"/> کلاس‌های آنلاین<br/><b>آسان و سریع</b></div>
              </div>
            </div>

            <div className="section-heading">
              <div><p className="eyebrow">شروع کنید</p><h2>آماده شروع کلاس هستید؟</h2></div>
              <span className="muted">یکی از گزینه‌ها را انتخاب کنید</span>
            </div>

            <div className="action-grid">
              <article className="action-card create-card">
                <div className="card-icon purple"><Video/></div>
                <h3>ایجاد کلاس جدید</h3>
                <p>یک کلاس آنلاین جدید بسازید و لینک آن را برای دیگران بفرستید.</p>
                <button className="text-button" onClick={createMeeting}>ایجاد کلاس <span>←</span></button>
              </article>

              <article className="action-card">
                <div className="card-icon blue"><Users/></div>
                <h3>پیوستن به کلاس</h3>
                <p>کدی را که معلم برای شما فرستاده وارد کنید.</p>
                <form className="join-form" onSubmit={e => { e.preventDefault(); joinMeeting() }}>
                  <input id="join-code" value={roomInput} onChange={e => setRoomInput(e.target.value)} placeholder="کد کلاس را وارد کنید"/>
                  <button className="join-button" aria-label="پیوستن"><DoorOpen size={19}/></button>
                </form>
              </article>
            </div>

            <div className="info-strip">
              <ShieldCheck size={20}/>
              <div><strong>کلاس آنلاین</strong><p>برای استفاده از دوربین و میکروفون، اجازه مرورگر را تأیید کنید.</p></div>
            </div>
          </section>
        ) : (
          <section className="meeting-page">
            <div className="meeting-header">
              <div>
                <div className="live-label"><span className="pulse"/> کلاس زنده</div>
                <h2>{meeting.room}</h2>
                <p>{meeting.role === 'teacher' ? 'سازنده کلاس' : 'شرکت‌کننده در کلاس'} · {participants.length + 1} نفر</p>
              </div>
              <div className="meeting-actions">
                <button className="secondary compact" onClick={copyInvite}>{copied ? <Check size={17}/> : <Copy size={17}/>} {copied ? 'کپی شد' : 'کپی لینک دعوت'}</button>
                <button className="danger compact" onClick={leaveMeeting}><PhoneOff size={17}/> خروج از کلاس</button>
              </div>
            </div>

            <div className="meeting-layout">
              <div className="video-panel">
                <div className="video-frame" ref={containerRef}>
                  <div className="loading-meeting">
                    <div className="spinner"/>
                    <strong>{joining ? 'در حال اتصال به کلاس...' : 'در حال بارگذاری کلاس...'}</strong>
                    <span>در صورت درخواست، اجازه دوربین و میکروفون را بدهید.</span>
                  </div>
                </div>
                <div className="call-controls">
                  <button className={`call-control ${micOn ? '' : 'off'}`} onClick={toggleMic}>
                    <span>{micOn ? <Mic/> : <MicOff/>}</span><small>{micOn ? 'قطع صدا' : 'وصل صدا'}</small>
                  </button>
                  <button className={`call-control ${cameraOn ? '' : 'off'}`} onClick={toggleCamera}>
                    <span>{cameraOn ? <Camera/> : <CameraOff/>}</span><small>{cameraOn ? 'خاموش کردن دوربین' : 'روشن کردن دوربین'}</small>
                  </button>
                  <button className="call-control leave-control" onClick={leaveMeeting}>
                    <span><PhoneOff/></span><small>خروج</small>
                  </button>
                </div>
              </div>

              <aside className="meeting-side">
                <div className="side-title"><div><Users size={18}/><strong>شرکت‌کنندگان</strong></div><span>{participants.length + 1}</span></div>
                <div className="person-row">
                  <div className="avatar">{profileName[0]}</div>
                  <div className="person-details"><strong>{profileName} (شما)</strong><small>{meeting.role === 'teacher' ? 'سازنده کلاس' : 'شرکت‌کننده'}</small></div>
                  {meeting.role === 'teacher' && <Crown size={16} className="crown"/>}
                </div>

                {participants.map(p => (
                  <div className="person-row" key={p.participantId}>
                    <div className="avatar guest">{(p.displayName || 'م')[0]}</div>
                    <div className="person-details"><strong>{p.displayName || 'مهمان'}</strong><small>شرکت‌کننده</small></div>
                    {meeting.role === 'teacher' && <button className="kick-btn" title="حذف شرکت‌کننده" onClick={() => kick(p.participantId)}><X size={15}/></button>}
                  </div>
                ))}

                {meeting.role === 'teacher' && (
                  <div className="teacher-tools">
                    <div className="teacher-label"><Crown size={15}/> ابزارهای معلم</div>
                    <button className="tool-button" onClick={muteEveryone}><MicOff size={16}/> قطع صدای همه</button>
                    <p>این امکانات به دسترسی مدیر در سرور Jitsi نیاز دارند.</p>
                  </div>
                )}

                <div className="meeting-tip"><AlertCircle size={16}/><span>هنگام شرکت در کلاس، این برگه را باز نگه دارید.</span></div>
              </aside>
            </div>
          </section>
        )}
      </main>

      {notice && <div className="toast"><Check size={17}/>{notice}</div>}
      {menuOpen && <button className="scrim" onClick={() => setMenuOpen(false)} aria-label="بستن منو"/>}
    </div>
  )
}
