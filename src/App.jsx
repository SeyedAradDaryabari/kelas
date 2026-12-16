import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Video, Plus, DoorOpen, BookOpen, Users, Settings, Copy, Check,
  Mic, MicOff, Camera, CameraOff, PhoneOff, ShieldCheck, Crown,
  Link2, Menu, X, LogOut, UserRound, Monitor, AlertCircle
} from 'lucide-react'

const JITSI_DOMAIN = 'meet.jit.si'
const randomCode = () => Math.random().toString(36).slice(2, 8).toUpperCase()
const randomSecret = () => crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`

function readProfile() {
  try { return JSON.parse(localStorage.getItem('classroom-profile')) || null } catch { return null }
}

export default function App() {
  const [profile, setProfile] = useState(readProfile)
  const [nameInput, setNameInput] = useState('')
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

  const inviteUrl = useMemo(() => {
    if (!meeting) return ''
    return `${location.origin}${location.pathname}?room=${encodeURIComponent(meeting.room)}`
  }, [meeting])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 3500)
    return () => clearTimeout(t)
  }, [notice])

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const room = params.get('room')
    if (room) setRoomInput(room)
  }, [])

  function saveProfile(e) {
    e.preventDefault()
    const clean = nameInput.trim().slice(0, 40)
    if (!clean) return
    const p = { name: clean }
    localStorage.setItem('classroom-profile', JSON.stringify(p))
    setProfile(p)
  }

  function createMeeting() {
    const room = `Classroom-${randomCode()}-${randomCode()}`
    const hostKey = randomSecret()
    sessionStorage.setItem(`classroom-host-${room}`, hostKey)
    setMeeting({ room, role: 'teacher', hostKey })
    setJoining(true)
    setMenuOpen(false)
  }

  function joinMeeting() {
    const room = roomInput.trim().replace(/[^a-zA-Z0-9_-]/g, '')
    if (room.length < 4) {
      setNotice('Enter a valid meeting code.')
      return
    }
    const hostKey = sessionStorage.getItem(`classroom-host-${room}`)
    setMeeting({ room, role: hostKey ? 'teacher' : 'student', hostKey })
    setJoining(true)
    setMenuOpen(false)
  }

  useEffect(() => {
    if (!meeting || !containerRef.current) return
    let cancelled = false
    let api
    const load = () => {
      if (cancelled || !window.JitsiMeetExternalAPI || !containerRef.current) return
      containerRef.current.innerHTML = ''
      const isTeacher = meeting.role === 'teacher'
      api = new window.JitsiMeetExternalAPI(JITSI_DOMAIN, {
        roomName: meeting.room,
        parentNode: containerRef.current,
        width: '100%',
        height: '100%',
        userInfo: { displayName: profile.name },
        configOverwrite: {
          startWithAudioMuted: false,
          startWithVideoMuted: false,
          prejoinPageEnabled: true,
          disableDeepLinking: true,
          enableWelcomePage: false,
          toolbarButtons: [
            'microphone', 'camera', 'desktop', 'chat', 'raisehand',
            'participants-pane', 'tileview', 'hangup', 'fullscreen'
          ],
        },
        interfaceConfigOverwrite: {
          SHOW_JITSI_WATERMARK: false,
          SHOW_WATERMARK_FOR_GUESTS: false,
          DEFAULT_BACKGROUND: '#111827',
          MOBILE_APP_PROMO: false,
          TOOLBAR_BUTTONS: [
            'microphone', 'camera', 'desktop', 'chat', 'raisehand',
            'participants-pane', 'tileview', 'hangup', 'fullscreen'
          ],
        },
      })
      apiRef.current = api
      api.addEventListener('videoConferenceJoined', () => {
        setJoining(false)
        setNotice(isTeacher
          ? 'You created this room. Jitsi decides actual moderator permissions.'
          : 'You joined the class.')
        refreshParticipants()
      })
      api.addEventListener('participantJoined', refreshParticipants)
      api.addEventListener('participantLeft', refreshParticipants)
      api.addEventListener('audioMuteStatusChanged', e => setMicOn(!e.muted))
      api.addEventListener('videoMuteStatusChanged', e => setCameraOn(!e.muted))
      api.addEventListener('readyToClose', leaveMeeting)
    }
    if (window.JitsiMeetExternalAPI) load()
    else {
      const existing = document.querySelector('script[data-jitsi-api]')
      if (existing) existing.addEventListener('load', load, { once: true })
      else {
        const script = document.createElement('script')
        script.src = `https://${JITSI_DOMAIN}/external_api.js`
        script.async = true
        script.dataset.jitsiApi = 'true'
        script.onload = load
        script.onerror = () => setNotice('Could not load Jitsi. Check your internet connection.')
        document.body.appendChild(script)
      }
    }
    function refreshParticipants() {
      if (!apiRef.current) return
      try { setParticipants(apiRef.current.getParticipantsInfo() || []) } catch {}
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
    setNotice('Mute-all command sent. Jitsi moderator permissions are required.')
  }
  function copyInvite() {
    navigator.clipboard?.writeText(inviteUrl).then(() => {
      setCopied(true); setTimeout(() => setCopied(false), 1800)
    }).catch(() => setNotice('Copy failed. Copy the invite link from your address bar.'))
  }
  function kick(id) {
    apiRef.current?.executeCommand('kickParticipant', id)
  }

  if (!profile) {
    return <main className="welcome-screen">
      <div className="welcome-card">
        <div className="brand-mark"><BookOpen size={25}/></div>
        <p className="eyebrow">YOUR ONLINE CLASSROOM</p>
        <h1>Learning starts<br/><span>together.</span></h1>
        <p className="muted">Join a class, meet your teacher, and talk face-to-face.</p>
        <form onSubmit={saveProfile}>
          <label htmlFor="displayName">What should we call you?</label>
          <input id="displayName" autoFocus maxLength="40" value={nameInput} onChange={e => setNameInput(e.target.value)} placeholder="Your name" />
          <button className="primary full" type="submit">Continue <span>→</span></button>
        </form>
        <p className="tiny">You can change your display name by clearing this site's local data.</p>
      </div>
    </main>
  }

  return <div className="app-shell">
    <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
      <div className="brand"><div className="brand-mark"><BookOpen size={21}/></div><span>Classroom</span><button className="icon-btn mobile-close" onClick={() => setMenuOpen(false)}><X/></button></div>
      <div className="nav-label">WORKSPACE</div>
      <button className={`nav-item ${!meeting ? 'active' : ''}`} onClick={() => { setMeeting(null); setMenuOpen(false) }}><Monitor size={18}/> Dashboard</button>
      <button className="nav-item" onClick={() => { setNotice('Your recent meetings will appear here in a future version.'); setMenuOpen(false) }}><BookOpen size={18}/> My classes</button>
      <div className="sidebar-bottom">
        <div className="profile-chip"><div className="avatar">{profile.name[0].toUpperCase()}</div><div><strong>{profile.name}</strong><small>Student account</small></div><Settings size={17}/></div>
      </div>
    </aside>

    <main className="main-area">
      <header className="topbar">
        <button className="icon-btn mobile-menu" onClick={() => setMenuOpen(true)}><Menu/></button>
        <div className="breadcrumb">Workspace <span>/</span> {meeting ? 'Live meeting' : 'Dashboard'}</div>
        <div className="top-user"><span className="online-dot"/> Online <div className="avatar small">{profile.name[0].toUpperCase()}</div></div>
      </header>

      {!meeting ? <section className="dashboard">
        <div className="hero">
          <div className="hero-copy">
            <div className="eyebrow light">CLASSROOM • VIDEO LEARNING</div>
            <h1>Good to see you,<br/>{profile.name.split(' ')[0]}.</h1>
            <p>Your next great class is just one click away.</p>
            <div className="hero-actions">
              <button className="primary" onClick={createMeeting}><Plus size={18}/> Create a meeting</button>
              <button className="secondary" onClick={() => document.getElementById('join-code')?.focus()}><DoorOpen size={18}/> Join a meeting</button>
            </div>
          </div>
          <div className="hero-art"><div className="art-circle"><Video size={58}/></div><div className="art-dot one"/><div className="art-dot two"/><div className="art-card"><span className="pulse"/> Live classes<br/><b>Made simple</b></div></div>
        </div>

        <div className="section-heading"><div><p className="eyebrow">GET STARTED</p><h2>Ready for class?</h2></div><span className="muted">Choose what you'd like to do</span></div>
        <div className="action-grid">
          <article className="action-card create-card"><div className="card-icon purple"><Video/></div><h3>Create a meeting</h3><p>Start a new class. You'll be marked as its creator in Classroom.</p><button className="text-button" onClick={createMeeting}>Create meeting <span>→</span></button></article>
          <article className="action-card"><div className="card-icon blue"><Users/></div><h3>Join a meeting</h3><p>Enter the meeting code shared by your teacher.</p><form className="join-form" onSubmit={e => {e.preventDefault(); joinMeeting()}}><input id="join-code" value={roomInput} onChange={e => setRoomInput(e.target.value)} placeholder="Enter meeting code"/><button className="join-button" aria-label="Join meeting"><DoorOpen size={19}/></button></form></article>
        </div>
        <div className="info-strip"><ShieldCheck size={20}/><div><strong>Simple and secure by design</strong><p>Meetings use Jitsi Meet. Your browser will ask permission before using your microphone or camera.</p></div></div>
      </section> : <section className="meeting-page">
        <div className="meeting-header">
          <div><div className="live-label"><span className="pulse"/> LIVE SESSION</div><h2>{meeting.room}</h2><p>{meeting.role === 'teacher' ? 'Meeting creator' : 'You are attending this class'} · {participants.length + 1} participants</p></div>
          <div className="meeting-actions"><button className="secondary compact" onClick={copyInvite}>{copied ? <Check size={17}/> : <Copy size={17}/>} {copied ? 'Copied' : 'Copy invite'}</button><button className="danger compact" onClick={leaveMeeting}><PhoneOff size={17}/> Leave</button></div>
        </div>
        <div className="meeting-layout">
          <div className="video-panel">
            <div className="video-frame" ref={containerRef}>
              <div className="loading-meeting"><div className="spinner"/><strong>{joining ? 'Connecting to your class…' : 'Loading meeting…'}</strong><span>Allow camera and microphone access when asked.</span></div>
            </div>
            <div className="call-controls">
              <button className={`call-control ${micOn ? '' : 'off'}`} onClick={toggleMic}><span>{micOn ? <Mic/> : <MicOff/>}</span><small>{micOn ? 'Mute' : 'Unmute'}</small></button>
              <button className={`call-control ${cameraOn ? '' : 'off'}`} onClick={toggleCamera}><span>{cameraOn ? <Camera/> : <CameraOff/>}</span><small>{cameraOn ? 'Stop video' : 'Start video'}</small></button>
              <button className="call-control leave-control" onClick={leaveMeeting}><span><PhoneOff/></span><small>Leave</small></button>
            </div>
          </div>
          <aside className="meeting-side">
            <div className="side-title"><div><Users size={18}/><strong>People</strong></div><span>{participants.length + 1}</span></div>
            <div className="person-row"><div className="avatar">{profile.name[0].toUpperCase()}</div><div className="person-details"><strong>{profile.name} (You)</strong><small>{meeting.role === 'teacher' ? 'Meeting creator' : 'Participant'}</small></div>{meeting.role === 'teacher' && <Crown size={16} className="crown"/>}</div>
            {participants.map(p => <div className="person-row" key={p.participantId}><div className="avatar guest">{(p.displayName || 'G')[0].toUpperCase()}</div><div className="person-details"><strong>{p.displayName || 'Guest'}</strong><small>Participant</small></div>{meeting.role === 'teacher' && <button className="kick-btn" title="Remove participant" onClick={() => kick(p.participantId)}><X size={15}/></button>}</div>)}
            {meeting.role === 'teacher' && <div className="teacher-tools"><div className="teacher-label"><Crown size={15}/> TEACHER TOOLS</div><button className="tool-button" onClick={muteEveryone}><MicOff size={16}/> Mute everyone</button><p>These controls require moderator privileges from the Jitsi server.</p></div>}
            <div className="meeting-tip"><AlertCircle size={16}/><span>Keep your browser tab open while attending class.</span></div>
          </aside>
        </div>
      </section>}
    </main>
    {notice && <div className="toast"><Check size={17}/>{notice}</div>}
    {menuOpen && <button className="scrim" onClick={() => setMenuOpen(false)} aria-label="Close menu"/>}
  </div>
}
