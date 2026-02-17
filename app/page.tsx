'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent, extractText } from '@/lib/aiAgent'
import type { AIAgentResponse } from '@/lib/aiAgent'
import { uploadAndTrainDocument, deleteDocuments, getDocuments } from '@/lib/ragKnowledgeBase'
import type { RAGDocument } from '@/lib/ragKnowledgeBase'
import { useLyzrAgentEvents } from '@/lib/lyzrAgentEvents'
import { AgentActivityPanel } from '@/components/AgentActivityPanel'
import { FiPhone, FiPhoneOff, FiMic, FiMicOff, FiSend, FiSearch, FiFilter, FiDownload, FiSettings, FiChevronRight, FiClock, FiUser, FiMessageSquare, FiHome, FiList, FiBarChart2, FiUpload, FiTrash2, FiPlus, FiX, FiCheck, FiAlertCircle, FiEdit2, FiPhoneIncoming, FiPhoneCall, FiActivity } from 'react-icons/fi'

// ── Constants ──
const VOICE_AGENT_ID = '6994b9c5fcfde4a00291edba'
const CHAT_AGENT_ID = '6994b9c5fcfde4a00291edbc'
const BUSINESS_KB_RAG_ID = '6994b9a5869797813b0a0b84'
const CALL_LOGS_RAG_ID = '6994b9a5869797813b0a0b86'

// ── Types ──
type CallStatus = 'answered' | 'missed' | 'follow-up'
type Screen = 'dashboard' | 'history' | 'insights' | 'settings'
type VoiceStatus = 'idle' | 'connecting' | 'connected' | 'ended'
type SettingsTab = 'business' | 'services' | 'faqs' | 'greeting' | 'kb'

interface CallLog {
  id: string
  callerName: string
  callerPhone: string
  time: string
  date: string
  duration: string
  status: CallStatus
  summary: string
  transcript: Array<{ role: string; text: string; time: string }>
}

interface ChatMessage {
  role: 'user' | 'agent'
  text: string
  timestamp: string
}

interface ServiceItem {
  id: string
  name: string
  price: string
  description: string
}

interface FAQItem {
  id: string
  question: string
  answer: string
}

interface CallInsightsResponse {
  summary?: string
  insights?: string
  data_points?: string
  recommendations?: string
  follow_up_actions?: string
}

// ── Mock Data ──
const MOCK_CALLS: CallLog[] = [
  { id: '1', callerName: 'Sarah Johnson', callerPhone: '+1 (555) 123-4567', time: '10:32 AM', date: '2026-02-17', duration: '3:45', status: 'answered', summary: 'Asked about business hours and weekend availability for a consultation.', transcript: [{ role: 'agent', text: 'Good morning! Thank you for calling. How can I help you today?', time: '10:32:01' }, { role: 'caller', text: 'Hi, I wanted to know your business hours.', time: '10:32:15' }, { role: 'agent', text: 'Of course! We are open Monday through Friday, 9 AM to 6 PM, and Saturday from 10 AM to 4 PM. We are closed on Sundays.', time: '10:32:20' }, { role: 'caller', text: 'Great, thank you!', time: '10:32:45' }, { role: 'agent', text: 'You\'re welcome! Is there anything else I can help with?', time: '10:32:48' }] },
  { id: '2', callerName: 'Michael Chen', callerPhone: '+1 (555) 234-5678', time: '11:15 AM', date: '2026-02-17', duration: '5:12', status: 'answered', summary: 'Inquiry about premium service package pricing and availability.', transcript: [{ role: 'agent', text: 'Hello! Thank you for calling. How may I assist you?', time: '11:15:01' }, { role: 'caller', text: 'I am interested in your premium service package.', time: '11:15:10' }, { role: 'agent', text: 'Our premium package includes full-service support, priority scheduling, and dedicated account management. The monthly rate starts at $299.', time: '11:15:18' }, { role: 'caller', text: 'Can I schedule a demo?', time: '11:15:45' }, { role: 'agent', text: 'Absolutely! I can help you set that up. What date works best for you?', time: '11:15:50' }] },
  { id: '3', callerName: 'Unknown Caller', callerPhone: '+1 (555) 345-6789', time: '11:45 AM', date: '2026-02-17', duration: '0:00', status: 'missed', summary: 'Missed call - no voicemail left.', transcript: [] },
  { id: '4', callerName: 'Emma Williams', callerPhone: '+1 (555) 456-7890', time: '12:08 PM', date: '2026-02-17', duration: '7:23', status: 'follow-up', summary: 'Requested callback regarding contract renewal terms and new pricing structure.', transcript: [{ role: 'agent', text: 'Good afternoon! How can I help you today?', time: '12:08:01' }, { role: 'caller', text: 'Hi, I need to discuss my contract renewal. There are some changes I want to review.', time: '12:08:12' }, { role: 'agent', text: 'Of course, I would be happy to help with that. Could you provide your account number?', time: '12:08:20' }, { role: 'caller', text: 'It is AC-4592. I want to understand the new pricing.', time: '12:08:35' }, { role: 'agent', text: 'Thank you. Let me pull up your account details. I see your contract is up for renewal next month. I will have our account manager call you back with the detailed pricing changes.', time: '12:08:42' }, { role: 'caller', text: 'That would be great. Please have them call before 3 PM.', time: '12:09:10' }] },
  { id: '5', callerName: 'James Rodriguez', callerPhone: '+1 (555) 567-8901', time: '1:20 PM', date: '2026-02-17', duration: '2:15', status: 'answered', summary: 'Confirmed appointment for Thursday at 2 PM.', transcript: [{ role: 'agent', text: 'Thank you for calling! How can I help?', time: '1:20:01' }, { role: 'caller', text: 'I am calling to confirm my appointment for Thursday.', time: '1:20:08' }, { role: 'agent', text: 'Let me check that for you. Yes, you have an appointment scheduled for Thursday at 2 PM. All confirmed!', time: '1:20:15' }, { role: 'caller', text: 'Perfect, see you then.', time: '1:20:35' }] },
  { id: '6', callerName: 'Unknown Caller', callerPhone: '+1 (555) 678-9012', time: '2:00 PM', date: '2026-02-17', duration: '0:00', status: 'missed', summary: 'Missed call - no voicemail left.', transcript: [] },
  { id: '7', callerName: 'Olivia Martinez', callerPhone: '+1 (555) 789-0123', time: '2:30 PM', date: '2026-02-17', duration: '4:58', status: 'answered', summary: 'Asked about cancellation policy and refund process for unused credits.', transcript: [{ role: 'agent', text: 'Hello, how may I help you today?', time: '2:30:01' }, { role: 'caller', text: 'I need to understand your cancellation policy.', time: '2:30:10' }, { role: 'agent', text: 'Our cancellation policy allows for full refund within 30 days. After that, a prorated refund is available. Would you like me to email you the full policy details?', time: '2:30:18' }, { role: 'caller', text: 'Yes please, my email is olivia@example.com.', time: '2:30:40' }] },
  { id: '8', callerName: 'David Kim', callerPhone: '+1 (555) 890-1234', time: '3:10 PM', date: '2026-02-17', duration: '6:32', status: 'follow-up', summary: 'Technical support request for integration setup, needs engineer callback.', transcript: [{ role: 'agent', text: 'Thank you for calling! How can I assist you?', time: '3:10:01' }, { role: 'caller', text: 'I am having trouble setting up the API integration with our system.', time: '3:10:12' }, { role: 'agent', text: 'I understand. Could you describe the error you are seeing?', time: '3:10:20' }, { role: 'caller', text: 'I keep getting authentication errors when trying to connect.', time: '3:10:35' }, { role: 'agent', text: 'That sounds like it might need our engineering team. Let me schedule a callback with a technical specialist. Is tomorrow morning good?', time: '3:10:42' }] },
  { id: '9', callerName: 'Lisa Thompson', callerPhone: '+1 (555) 901-2345', time: '3:45 PM', date: '2026-02-17', duration: '1:50', status: 'answered', summary: 'Quick check on delivery status for order #7842.', transcript: [{ role: 'agent', text: 'Hello! How can I help?', time: '3:45:01' }, { role: 'caller', text: 'Can you check my order status? Order number 7842.', time: '3:45:08' }, { role: 'agent', text: 'Let me look that up. Order #7842 is currently in transit and expected to arrive tomorrow by end of day.', time: '3:45:15' }, { role: 'caller', text: 'Thank you!', time: '3:45:30' }] },
  { id: '10', callerName: 'Robert Taylor', callerPhone: '+1 (555) 012-3456', time: '4:15 PM', date: '2026-02-17', duration: '3:08', status: 'answered', summary: 'New client inquiry about onboarding process and required documentation.', transcript: [{ role: 'agent', text: 'Welcome! How may I assist you today?', time: '4:15:01' }, { role: 'caller', text: 'I am a new client and want to understand the onboarding process.', time: '4:15:10' }, { role: 'agent', text: 'Great to hear! The onboarding process takes about 5-7 business days. You will need to provide your business registration, tax ID, and a signed service agreement. I can email you the complete checklist.', time: '4:15:18' }, { role: 'caller', text: 'That would be very helpful, thanks.', time: '4:15:45' }] },
  { id: '11', callerName: 'Unknown Caller', callerPhone: '+1 (555) 111-2222', time: '4:30 PM', date: '2026-02-17', duration: '0:00', status: 'missed', summary: 'Missed call - line was busy.', transcript: [] },
  { id: '12', callerName: 'Amanda Foster', callerPhone: '+1 (555) 222-3333', time: '9:15 AM', date: '2026-02-16', duration: '4:20', status: 'answered', summary: 'Discussed partnership opportunities and requested meeting with sales director.', transcript: [{ role: 'agent', text: 'Good morning! Thank you for calling.', time: '9:15:01' }, { role: 'caller', text: 'I am looking to explore partnership opportunities with your company.', time: '9:15:10' }, { role: 'agent', text: 'That sounds wonderful! Let me connect you with our business development team. May I have your name and company?', time: '9:15:18' }] },
  { id: '13', callerName: 'Brian Lee', callerPhone: '+1 (555) 333-4444', time: '10:45 AM', date: '2026-02-16', duration: '2:55', status: 'answered', summary: 'Billing inquiry about last month\'s invoice discrepancy.', transcript: [{ role: 'agent', text: 'Hello! How can I help?', time: '10:45:01' }, { role: 'caller', text: 'I see a charge on my invoice that I don\'t recognize.', time: '10:45:10' }, { role: 'agent', text: 'I understand your concern. Could you share the invoice number so I can review it with you?', time: '10:45:18' }] },
  { id: '14', callerName: 'Christina Patel', callerPhone: '+1 (555) 444-5555', time: '1:30 PM', date: '2026-02-16', duration: '8:10', status: 'follow-up', summary: 'Detailed product comparison request, needs custom proposal by Friday.', transcript: [{ role: 'agent', text: 'Welcome! How can I assist you today?', time: '1:30:01' }, { role: 'caller', text: 'I need a comparison of your Enterprise vs Professional plans for our team of 50.', time: '1:30:12' }, { role: 'agent', text: 'I can certainly help with that. For a team of 50, the Enterprise plan offers significant advantages including...', time: '1:30:20' }] },
  { id: '15', callerName: 'Daniel Wright', callerPhone: '+1 (555) 555-6666', time: '3:00 PM', date: '2026-02-16', duration: '1:30', status: 'answered', summary: 'Requested address and parking information for upcoming visit.', transcript: [{ role: 'agent', text: 'Hello! How may I help?', time: '3:00:01' }, { role: 'caller', text: 'Can you give me your office address and parking details?', time: '3:00:08' }, { role: 'agent', text: 'Of course! We are located at 500 Heritage Lane, Suite 200. Visitor parking is available in the front lot. No need to pre-register.', time: '3:00:15' }] },
  { id: '16', callerName: 'Grace Sullivan', callerPhone: '+1 (555) 666-7777', time: '4:45 PM', date: '2026-02-16', duration: '5:45', status: 'follow-up', summary: 'Escalation request regarding service disruption on account GS-1100.', transcript: [{ role: 'agent', text: 'Thank you for calling. How can I assist you?', time: '4:45:01' }, { role: 'caller', text: 'We have been experiencing service disruptions for 2 days and I need this escalated.', time: '4:45:10' }, { role: 'agent', text: 'I sincerely apologize for the disruption. Let me escalate this immediately to our service operations team.', time: '4:45:18' }] },
  { id: '17', callerName: 'Nathan Brooks', callerPhone: '+1 (555) 777-8888', time: '11:00 AM', date: '2026-02-15', duration: '3:22', status: 'answered', summary: 'Asked about training workshop schedule for next month.', transcript: [{ role: 'agent', text: 'Good morning! How can I help?', time: '11:00:01' }, { role: 'caller', text: 'When is the next training workshop available?', time: '11:00:08' }, { role: 'agent', text: 'Our next workshop is scheduled for March 10-12. Would you like to register?', time: '11:00:15' }] },
  { id: '18', callerName: 'Unknown Caller', callerPhone: '+1 (555) 888-9999', time: '2:15 PM', date: '2026-02-15', duration: '0:00', status: 'missed', summary: 'Missed call - after business hours.', transcript: [] },
]

const SUGGESTED_PROMPTS = [
  'Top call reasons this week',
  'Summarize today\'s missed calls',
  'How many calls about pricing?',
  'What are the most common follow-up requests?',
  'Average call duration trend',
]

// ── Helpers ──
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1 text-foreground">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1 text-foreground">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2 text-foreground">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm text-foreground/80">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm text-foreground/80">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm text-foreground/80">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) => i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part)
}

function formatCallDuration(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

function getStatusColor(status: CallStatus): string {
  switch (status) {
    case 'answered': return 'bg-green-100 text-green-800 border-green-200'
    case 'missed': return 'bg-red-100 text-red-800 border-red-200'
    case 'follow-up': return 'bg-amber-100 text-amber-800 border-amber-200'
    default: return 'bg-muted text-muted-foreground'
  }
}

function getStatusDot(status: CallStatus): string {
  switch (status) {
    case 'answered': return 'bg-green-500'
    case 'missed': return 'bg-red-500'
    case 'follow-up': return 'bg-amber-500'
    default: return 'bg-muted-foreground'
  }
}

// ── Stat Card ──
function StatCard({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-card border border-border rounded-lg p-5 flex items-start gap-4">
      <div className="w-11 h-11 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">{icon}</div>
      <div>
        <p className="text-xs font-sans tracking-wide text-muted-foreground uppercase">{label}</p>
        <p className="text-2xl font-serif font-semibold text-foreground mt-0.5">{value}</p>
        {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
      </div>
    </div>
  )
}

// ── Call Row ──
function CallRow({ call, compact, onClick }: { call: CallLog; compact?: boolean; onClick?: () => void }) {
  return (
    <button onClick={onClick} className="w-full text-left bg-card border border-border rounded-lg p-4 hover:shadow-md transition-all duration-200 group">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${call.status === 'missed' ? 'bg-red-50 text-red-600' : call.status === 'follow-up' ? 'bg-amber-50 text-amber-600' : 'bg-green-50 text-green-600'}`}>
            {call.status === 'missed' ? <FiPhoneOff className="w-4 h-4" /> : call.status === 'follow-up' ? <FiPhoneIncoming className="w-4 h-4" /> : <FiPhoneCall className="w-4 h-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground truncate">{call.callerName}</p>
            <p className="text-xs text-muted-foreground truncate">{call.callerPhone}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className={`text-xs px-2 py-0.5 rounded-full border font-sans ${getStatusColor(call.status)}`}>{call.status}</span>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">{call.time}</p>
            <p className="text-xs text-muted-foreground">{call.duration}</p>
          </div>
          <FiChevronRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
      </div>
      {!compact && <p className="text-xs text-muted-foreground mt-2 line-clamp-1">{call.summary}</p>}
    </button>
  )
}

// ── Sidebar Nav Item ──
function NavItem({ icon, label, active, onClick, collapsed }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void; collapsed: boolean }) {
  return (
    <button onClick={onClick} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 text-sm font-sans ${active ? 'bg-primary text-primary-foreground shadow-sm' : 'text-foreground/70 hover:bg-muted hover:text-foreground'}`}>
      <span className="shrink-0">{icon}</span>
      {!collapsed && <span className="truncate">{label}</span>}
    </button>
  )
}

// ── Main Page ──
export default function Page() {
  // ── Navigation ──
  const [screen, setScreen] = useState<Screen>('dashboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [sampleData, setSampleData] = useState(false)

  // ── Dashboard ──
  const [statusFilter, setStatusFilter] = useState<'all' | CallStatus>('all')

  // ── History ──
  const [searchQuery, setSearchQuery] = useState('')
  const [historyFilter, setHistoryFilter] = useState<'all' | CallStatus>('all')
  const [selectedCall, setSelectedCall] = useState<CallLog | null>(null)

  // ── Voice ──
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>('idle')
  const [voiceTranscript, setVoiceTranscript] = useState<Array<{ role: string; text: string; timestamp: string }>>([])
  const [isMuted, setIsMuted] = useState(false)
  const isMutedRef = useRef(false)
  const [callDuration, setCallDuration] = useState(0)
  const [showVoicePanel, setShowVoicePanel] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const nextPlayTimeRef = useRef(0)
  const sampleRateRef = useRef(24000)
  const callTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const transcriptEndRef = useRef<HTMLDivElement | null>(null)

  // ── Insights Chat ──
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [insightLoading, setInsightLoading] = useState(false)
  const chatEndRef = useRef<HTMLDivElement | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)

  // ── Agent Activity ──
  const agentActivity = useLyzrAgentEvents(sessionId)
  const [showActivityPanel, setShowActivityPanel] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // ── Settings ──
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('business')
  const [businessInfo, setBusinessInfo] = useState({ name: '', hours: '', address: '', phone: '' })
  const [services, setServices] = useState<ServiceItem[]>([])
  const [faqs, setFaqs] = useState<FAQItem[]>([])
  const [greetingScript, setGreetingScript] = useState('')
  const [saveMessage, setSaveMessage] = useState('')
  const [kbDocuments, setKbDocuments] = useState<RAGDocument[]>([])
  const [kbLoading, setKbLoading] = useState(false)
  const [kbMessage, setKbMessage] = useState('')
  const [kbUploading, setKbUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // ── Sample Data Toggle ──
  useEffect(() => {
    if (sampleData) {
      setBusinessInfo({ name: 'Heritage Consulting Group', hours: 'Mon-Fri 9:00 AM - 6:00 PM, Sat 10:00 AM - 4:00 PM', address: '500 Heritage Lane, Suite 200, Boston, MA 02110', phone: '+1 (555) 100-2000' })
      setServices([
        { id: '1', name: 'Initial Consultation', price: '$150', description: '60-minute strategy session' },
        { id: '2', name: 'Premium Package', price: '$299/mo', description: 'Full-service support and priority scheduling' },
        { id: '3', name: 'Enterprise Plan', price: '$799/mo', description: 'Dedicated account manager and custom integrations' },
      ])
      setFaqs([
        { id: '1', question: 'What are your business hours?', answer: 'We are open Monday through Friday, 9 AM to 6 PM, and Saturday from 10 AM to 4 PM.' },
        { id: '2', question: 'How do I cancel my subscription?', answer: 'You can cancel anytime within 30 days for a full refund. After 30 days, a prorated refund is available.' },
        { id: '3', question: 'Do you offer free trials?', answer: 'Yes, we offer a 14-day free trial on all plans. No credit card required.' },
      ])
      setGreetingScript('Good [morning/afternoon]! Thank you for calling Heritage Consulting Group. My name is the AI assistant. How can I help you today?')
    } else {
      setBusinessInfo({ name: '', hours: '', address: '', phone: '' })
      setServices([])
      setFaqs([])
      setGreetingScript('')
    }
  }, [sampleData])

  // ── Sync isMutedRef ──
  useEffect(() => {
    isMutedRef.current = isMuted
  }, [isMuted])

  // ── Auto-scroll chat ──
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  // ── Auto-scroll transcript ──
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [voiceTranscript])

  // ── Computed data ──
  const calls = sampleData ? MOCK_CALLS : []
  const todayCalls = calls.filter(c => c.date === '2026-02-17')
  const answeredToday = todayCalls.filter(c => c.status === 'answered').length
  const missedToday = todayCalls.filter(c => c.status === 'missed').length
  const followUpToday = todayCalls.filter(c => c.status === 'follow-up').length

  const dashboardFiltered = statusFilter === 'all' ? todayCalls : todayCalls.filter(c => c.status === statusFilter)

  const historyFiltered = calls.filter(c => {
    const matchesSearch = !searchQuery || c.callerName.toLowerCase().includes(searchQuery.toLowerCase()) || c.callerPhone.includes(searchQuery) || c.summary.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesFilter = historyFilter === 'all' || c.status === historyFilter
    return matchesSearch && matchesFilter
  })

  // ── Voice Session ──
  const cleanup = useCallback(() => {
    if (callTimerRef.current) clearInterval(callTimerRef.current)
    callTimerRef.current = null
    if (processorRef.current) { try { processorRef.current.disconnect() } catch (_e) { /* ignore */ } }
    processorRef.current = null
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') { try { audioContextRef.current.close() } catch (_e) { /* ignore */ } }
    audioContextRef.current = null
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop())
    streamRef.current = null
    nextPlayTimeRef.current = 0
  }, [])

  const startVoiceSession = useCallback(async () => {
    setVoiceStatus('connecting')
    setVoiceTranscript([])
    setCallDuration(0)
    setShowVoicePanel(true)
    setActiveAgentId(VOICE_AGENT_ID)

    try {
      const res = await fetch('https://voice-sip.studio.lyzr.ai/session/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId: VOICE_AGENT_ID })
      })
      const data = await res.json()
      sampleRateRef.current = data?.audioConfig?.sampleRate || 24000

      const ws = new WebSocket(data.wsUrl)
      wsRef.current = ws

      ws.onopen = async () => {
        setVoiceStatus('connected')
        callTimerRef.current = setInterval(() => {
          setCallDuration(prev => prev + 1)
        }, 1000)

        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: { sampleRate: sampleRateRef.current, channelCount: 1, echoCancellation: true, noiseSuppression: true }
          })
          streamRef.current = stream

          const audioContext = new AudioContext({ sampleRate: sampleRateRef.current })
          audioContextRef.current = audioContext
          const source = audioContext.createMediaStreamSource(stream)
          const processor = audioContext.createScriptProcessor(4096, 1, 1)
          processorRef.current = processor

          const silentGain = audioContext.createGain()
          silentGain.gain.value = 0
          silentGain.connect(audioContext.destination)
          source.connect(processor)
          processor.connect(silentGain)

          processor.onaudioprocess = (e) => {
            if (isMutedRef.current) return
            const inputData = e.inputBuffer.getChannelData(0)
            const pcm16 = new Int16Array(inputData.length)
            for (let i = 0; i < inputData.length; i++) {
              pcm16[i] = Math.max(-32768, Math.min(32767, Math.floor(inputData[i] * 32768)))
            }
            const base64 = btoa(String.fromCharCode(...new Uint8Array(pcm16.buffer)))
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'audio', audio: base64, sampleRate: sampleRateRef.current }))
            }
          }
        } catch (micErr) {
          setVoiceTranscript(prev => [...prev, { role: 'system', text: 'Microphone access denied. Please allow microphone access and try again.', timestamp: new Date().toLocaleTimeString() }])
        }
      }

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          if (msg.type === 'audio' && msg.audio) {
            const binaryStr = atob(msg.audio)
            const bytes = new Uint8Array(binaryStr.length)
            for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i)
            const pcm16 = new Int16Array(bytes.buffer)
            const float32 = new Float32Array(pcm16.length)
            for (let i = 0; i < pcm16.length; i++) float32[i] = pcm16[i] / 32768

            if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
              const ctx = audioContextRef.current
              const buffer = ctx.createBuffer(1, float32.length, sampleRateRef.current)
              buffer.getChannelData(0).set(float32)
              const sourceNode = ctx.createBufferSource()
              sourceNode.buffer = buffer
              sourceNode.connect(ctx.destination)
              const now = ctx.currentTime
              const startTime = Math.max(now, nextPlayTimeRef.current)
              sourceNode.start(startTime)
              nextPlayTimeRef.current = startTime + buffer.duration
            }
          } else if (msg.type === 'transcript') {
            setVoiceTranscript(prev => [...prev, {
              role: msg.role || 'agent',
              text: msg.text || msg.transcript || '',
              timestamp: new Date().toLocaleTimeString()
            }])
          } else if (msg.type === 'clear') {
            nextPlayTimeRef.current = 0
          } else if (msg.type === 'error') {
            setVoiceTranscript(prev => [...prev, {
              role: 'system',
              text: msg.message || 'An error occurred during the call.',
              timestamp: new Date().toLocaleTimeString()
            }])
          }
        } catch (_e) { /* ignore parse errors */ }
      }

      ws.onclose = () => {
        setVoiceStatus('ended')
        cleanup()
        setActiveAgentId(null)
      }

      ws.onerror = () => {
        setVoiceStatus('ended')
        cleanup()
        setActiveAgentId(null)
      }
    } catch (err) {
      setVoiceStatus('ended')
      cleanup()
      setActiveAgentId(null)
      setVoiceTranscript(prev => [...prev, { role: 'system', text: 'Failed to start voice session. Please check your connection and try again.', timestamp: new Date().toLocaleTimeString() }])
    }
  }, [cleanup])

  const endVoiceSession = useCallback(() => {
    if (wsRef.current) {
      try { wsRef.current.close() } catch (_e) { /* ignore */ }
      wsRef.current = null
    }
    setVoiceStatus('ended')
    cleanup()
    setActiveAgentId(null)
  }, [cleanup])

  const toggleMute = useCallback(() => {
    setIsMuted(prev => !prev)
  }, [])

  // ── Insights Chat ──
  const sendInsightQuery = useCallback(async (message: string) => {
    if (!message.trim()) return
    setInsightLoading(true)
    setActiveAgentId(CHAT_AGENT_ID)
    agentActivity.setProcessing(true)

    const now = new Date().toLocaleTimeString()
    setChatMessages(prev => [...prev, { role: 'user', text: message, timestamp: now }])
    setChatInput('')

    try {
      const result = await callAIAgent(message, CHAT_AGENT_ID)

      if (result?.session_id && !sessionId) {
        setSessionId(result.session_id)
      }

      if (result?.success && result?.response?.result) {
        const r = result.response.result as CallInsightsResponse
        let responseText = ''
        if (r.summary) responseText += r.summary + '\n\n'
        if (r.insights) responseText += '**Insights:**\n' + r.insights + '\n\n'
        if (r.data_points) responseText += '**Data Points:**\n' + r.data_points + '\n\n'
        if (r.recommendations) responseText += '**Recommendations:**\n' + r.recommendations + '\n\n'
        if (r.follow_up_actions) responseText += '**Follow-up Actions:**\n' + r.follow_up_actions

        const finalText = responseText.trim() || extractText(result.response) || 'No insights available for this query.'
        setChatMessages(prev => [...prev, { role: 'agent', text: finalText, timestamp: new Date().toLocaleTimeString() }])
      } else {
        const fallback = result?.response?.message || result?.error || 'I could not process that request. Please try again.'
        setChatMessages(prev => [...prev, { role: 'agent', text: fallback, timestamp: new Date().toLocaleTimeString() }])
      }
    } catch (err) {
      setChatMessages(prev => [...prev, { role: 'agent', text: 'An error occurred. Please try again.', timestamp: new Date().toLocaleTimeString() }])
    }

    setInsightLoading(false)
    setActiveAgentId(null)
    agentActivity.setProcessing(false)
  }, [sessionId, agentActivity])

  // ── Knowledge Base ──
  const loadKBDocuments = useCallback(async () => {
    setKbLoading(true)
    setKbMessage('')
    try {
      const result = await getDocuments(BUSINESS_KB_RAG_ID)
      if (result?.success && Array.isArray(result?.documents)) {
        setKbDocuments(result.documents)
      } else {
        setKbDocuments([])
        setKbMessage(result?.error || 'No documents found.')
      }
    } catch (err) {
      setKbMessage('Failed to load documents.')
    }
    setKbLoading(false)
  }, [])

  const handleKBUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setKbUploading(true)
    setKbMessage('')
    try {
      const result = await uploadAndTrainDocument(BUSINESS_KB_RAG_ID, file)
      if (result?.success) {
        setKbMessage('Document uploaded and training started successfully.')
        await loadKBDocuments()
      } else {
        setKbMessage(result?.error || 'Upload failed.')
      }
    } catch (err) {
      setKbMessage('Upload failed. Please try again.')
    }
    setKbUploading(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }, [loadKBDocuments])

  const handleKBDelete = useCallback(async (fileName: string) => {
    setKbLoading(true)
    setKbMessage('')
    try {
      const result = await deleteDocuments(BUSINESS_KB_RAG_ID, [fileName])
      if (result?.success) {
        setKbMessage('Document deleted successfully.')
        await loadKBDocuments()
      } else {
        setKbMessage(result?.error || 'Delete failed.')
      }
    } catch (err) {
      setKbMessage('Delete failed. Please try again.')
    }
    setKbLoading(false)
  }, [loadKBDocuments])

  useEffect(() => {
    if (settingsTab === 'kb') {
      loadKBDocuments()
    }
  }, [settingsTab, loadKBDocuments])

  // ── Settings Save ──
  const handleSave = useCallback(() => {
    setSaveMessage('Settings saved successfully.')
    const timer = setTimeout(() => setSaveMessage(''), 3000)
    return () => clearTimeout(timer)
  }, [])

  // ── Add Service ──
  const addService = useCallback(() => {
    setServices(prev => [...prev, { id: Date.now().toString(), name: '', price: '', description: '' }])
  }, [])

  const removeService = useCallback((id: string) => {
    setServices(prev => prev.filter(s => s.id !== id))
  }, [])

  const updateService = useCallback((id: string, field: keyof ServiceItem, value: string) => {
    setServices(prev => prev.map(s => s.id === id ? { ...s, [field]: value } : s))
  }, [])

  // ── Add FAQ ──
  const addFAQ = useCallback(() => {
    setFaqs(prev => [...prev, { id: Date.now().toString(), question: '', answer: '' }])
  }, [])

  const removeFAQ = useCallback((id: string) => {
    setFaqs(prev => prev.filter(f => f.id !== id))
  }, [])

  const updateFAQ = useCallback((id: string, field: keyof FAQItem, value: string) => {
    setFaqs(prev => prev.map(f => f.id === id ? { ...f, [field]: value } : f))
  }, [])

  // ── Render Screens ──

  // Dashboard
  const renderDashboard = () => (
    <div className="space-y-6">
      {/* Stats Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={<FiPhone className="w-5 h-5" />} label="Calls Today" value={sampleData ? todayCalls.length : 0} sub={sampleData ? `${todayCalls.length} total calls` : 'No data yet'} />
        <StatCard icon={<FiCheck className="w-5 h-5" />} label="Answered" value={sampleData ? answeredToday : 0} sub={sampleData && todayCalls.length > 0 ? `${Math.round((answeredToday / todayCalls.length) * 100)}% answer rate` : '--'} />
        <StatCard icon={<FiPhoneOff className="w-5 h-5" />} label="Missed" value={sampleData ? missedToday : 0} sub={sampleData && todayCalls.length > 0 ? `${Math.round((missedToday / todayCalls.length) * 100)}% miss rate` : '--'} />
        <StatCard icon={<FiClock className="w-5 h-5" />} label="Avg Duration" value={sampleData ? '3:52' : '--:--'} sub={sampleData ? 'Across answered calls' : 'No data yet'} />
      </div>

      {/* Voice Call Card */}
      <div className="bg-card border border-border rounded-lg p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
              <FiPhoneCall className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 className="font-serif font-semibold text-foreground">Voice Receptionist</h3>
              <p className="text-xs text-muted-foreground font-sans">Start a live voice call with the AI receptionist</p>
            </div>
          </div>
          {voiceStatus === 'idle' || voiceStatus === 'ended' ? (
            <button onClick={startVoiceSession} className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm font-sans">
              <FiPhone className="w-4 h-4" /> Start Call
            </button>
          ) : voiceStatus === 'connecting' ? (
            <div className="flex items-center gap-2 px-4 py-2 bg-muted text-muted-foreground rounded-lg text-sm font-sans">
              <div className="w-4 h-4 border-2 border-muted-foreground border-t-transparent rounded-full animate-spin" />
              Connecting...
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button onClick={toggleMute} className={`p-2 rounded-lg transition-colors ${isMuted ? 'bg-red-100 text-red-600' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
                {isMuted ? <FiMicOff className="w-4 h-4" /> : <FiMic className="w-4 h-4" />}
              </button>
              <button onClick={endVoiceSession} className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm font-sans">
                <FiPhoneOff className="w-4 h-4" /> End Call
              </button>
            </div>
          )}
        </div>
        {voiceStatus === 'connected' && (
          <div className="flex items-center gap-4 text-sm text-muted-foreground font-sans">
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" /> Connected</span>
            <span><FiClock className="w-3 h-3 inline mr-1" />{formatCallDuration(callDuration)}</span>
            {isMuted && <span className="text-red-600">Muted</span>}
          </div>
        )}
      </div>

      {/* Voice Transcript Panel */}
      {showVoicePanel && (voiceStatus === 'connected' || voiceStatus === 'ended') && voiceTranscript.length > 0 && (
        <div className="bg-card border border-border rounded-lg">
          <div className="flex items-center justify-between px-5 py-3 border-b border-border">
            <h3 className="font-serif font-semibold text-foreground text-sm">Live Transcript</h3>
            <button onClick={() => setShowVoicePanel(false)} className="text-muted-foreground hover:text-foreground"><FiX className="w-4 h-4" /></button>
          </div>
          <div className="p-4 max-h-64 overflow-y-auto space-y-3">
            {voiceTranscript.map((t, i) => (
              <div key={i} className={`flex gap-3 ${t.role === 'caller' || t.role === 'user' ? 'justify-end' : ''}`}>
                {t.role !== 'caller' && t.role !== 'user' && (
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-sans ${t.role === 'system' ? 'bg-red-100 text-red-600' : 'bg-primary/10 text-primary'}`}>
                    {t.role === 'system' ? <FiAlertCircle className="w-3.5 h-3.5" /> : 'AI'}
                  </div>
                )}
                <div className={`max-w-[75%] px-3 py-2 rounded-lg text-sm font-sans ${t.role === 'caller' || t.role === 'user' ? 'bg-primary text-primary-foreground' : t.role === 'system' ? 'bg-red-50 text-red-800 border border-red-200' : 'bg-muted text-foreground'}`}>
                  <p>{t.text}</p>
                  <p className={`text-xs mt-1 ${t.role === 'caller' || t.role === 'user' ? 'text-primary-foreground/60' : 'text-muted-foreground'}`}>{t.timestamp}</p>
                </div>
                {(t.role === 'caller' || t.role === 'user') && (
                  <div className="w-7 h-7 rounded-full bg-accent/20 text-accent-foreground flex items-center justify-center shrink-0 text-xs font-sans">
                    <FiUser className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            ))}
            <div ref={transcriptEndRef} />
          </div>
        </div>
      )}

      {/* Recent Calls */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-serif font-semibold text-foreground text-lg">Recent Calls</h2>
          <div className="flex gap-1 font-sans">
            {(['all', 'answered', 'missed', 'follow-up'] as const).map(f => (
              <button key={f} onClick={() => setStatusFilter(f)} className={`px-3 py-1 text-xs rounded-full transition-colors ${statusFilter === f ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
                {f === 'all' ? 'All' : f === 'follow-up' ? 'Follow-up' : f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
        </div>
        {!sampleData ? (
          <div className="bg-card border border-border rounded-lg p-10 text-center">
            <FiPhone className="w-10 h-10 mx-auto text-muted-foreground/40 mb-3" />
            <p className="text-muted-foreground font-sans text-sm">No call data yet. Enable Sample Data to preview the dashboard.</p>
          </div>
        ) : dashboardFiltered.length === 0 ? (
          <div className="bg-card border border-border rounded-lg p-10 text-center">
            <FiFilter className="w-8 h-8 mx-auto text-muted-foreground/40 mb-2" />
            <p className="text-muted-foreground font-sans text-sm">No calls match this filter.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {dashboardFiltered.slice(0, 10).map(call => (
              <CallRow key={call.id} call={call} onClick={() => { setSelectedCall(call); setScreen('history') }} />
            ))}
          </div>
        )}
      </div>
    </div>
  )

  // History
  const renderHistory = () => (
    <div className="flex gap-4 h-full">
      {/* List */}
      <div className={`${selectedCall ? 'w-1/2' : 'w-full'} flex flex-col min-h-0`}>
        {/* Search & Filter */}
        <div className="flex gap-3 mb-4">
          <div className="flex-1 relative">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input type="text" placeholder="Search calls by name, number, or keyword..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full pl-9 pr-4 py-2 bg-card border border-border rounded-lg text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>
          <div className="flex gap-1">
            {(['all', 'answered', 'missed', 'follow-up'] as const).map(f => (
              <button key={f} onClick={() => setHistoryFilter(f)} className={`px-3 py-1.5 text-xs rounded-lg transition-colors font-sans ${historyFilter === f ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
                {f === 'all' ? 'All' : f === 'follow-up' ? 'Follow-up' : f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* Call List */}
        <div className="flex-1 overflow-y-auto space-y-2">
          {!sampleData ? (
            <div className="bg-card border border-border rounded-lg p-10 text-center">
              <FiList className="w-10 h-10 mx-auto text-muted-foreground/40 mb-3" />
              <p className="text-muted-foreground font-sans text-sm">No call history. Enable Sample Data to preview.</p>
            </div>
          ) : historyFiltered.length === 0 ? (
            <div className="bg-card border border-border rounded-lg p-10 text-center">
              <FiSearch className="w-8 h-8 mx-auto text-muted-foreground/40 mb-2" />
              <p className="text-muted-foreground font-sans text-sm">No calls match your search.</p>
            </div>
          ) : (
            historyFiltered.map(call => (
              <CallRow key={call.id} call={call} compact onClick={() => setSelectedCall(call)} />
            ))
          )}
        </div>
      </div>

      {/* Transcript Panel */}
      {selectedCall && (
        <div className="w-1/2 bg-card border border-border rounded-lg flex flex-col min-h-0">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <div>
              <h3 className="font-serif font-semibold text-foreground">{selectedCall.callerName}</h3>
              <p className="text-xs text-muted-foreground font-sans">{selectedCall.callerPhone} -- {selectedCall.date} {selectedCall.time}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-xs px-2 py-0.5 rounded-full border font-sans ${getStatusColor(selectedCall.status)}`}>{selectedCall.status}</span>
              <button onClick={() => setSelectedCall(null)} className="text-muted-foreground hover:text-foreground"><FiX className="w-4 h-4" /></button>
            </div>
          </div>
          <div className="px-5 py-3 border-b border-border bg-muted/30">
            <p className="text-xs text-muted-foreground font-sans"><strong>Duration:</strong> {selectedCall.duration} -- <strong>Summary:</strong> {selectedCall.summary}</p>
          </div>
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {!Array.isArray(selectedCall.transcript) || selectedCall.transcript.length === 0 ? (
              <div className="text-center py-10">
                <FiMessageSquare className="w-8 h-8 mx-auto text-muted-foreground/40 mb-2" />
                <p className="text-sm text-muted-foreground font-sans">No transcript available for this call.</p>
              </div>
            ) : (
              selectedCall.transcript.map((t, i) => (
                <div key={i} className="flex gap-3">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-sans mt-0.5 ${t.role === 'agent' ? 'bg-primary/10 text-primary' : 'bg-accent/20 text-accent-foreground'}`}>
                    {t.role === 'agent' ? 'AI' : <FiUser className="w-3.5 h-3.5" />}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-xs font-semibold text-foreground font-sans">{t.role === 'agent' ? 'AI Receptionist' : selectedCall.callerName}</span>
                      <span className="text-xs text-muted-foreground">{t.time}</span>
                    </div>
                    <p className="text-sm text-foreground/80 font-sans">{t.text}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )

  // Insights Chat
  const renderInsights = () => (
    <div className="flex flex-col h-full">
      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {chatMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
              <FiBarChart2 className="w-8 h-8 text-primary" />
            </div>
            <h3 className="font-serif font-semibold text-foreground text-lg mb-2">Call Insights</h3>
            <p className="text-sm text-muted-foreground font-sans mb-6 text-center max-w-md">Ask questions about your call data, get summaries, trends, and actionable recommendations.</p>
            <div className="flex flex-wrap gap-2 justify-center max-w-lg">
              {SUGGESTED_PROMPTS.map((prompt, i) => (
                <button key={i} onClick={() => sendInsightQuery(prompt)} className="px-3 py-2 bg-card border border-border rounded-lg text-xs font-sans text-foreground hover:bg-muted transition-colors">
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          chatMessages.map((msg, i) => (
            <div key={i} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : ''}`}>
              {msg.role === 'agent' && (
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                  <FiBarChart2 className="w-4 h-4 text-primary" />
                </div>
              )}
              <div className={`max-w-[70%] px-4 py-3 rounded-lg ${msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-card border border-border'}`}>
                {msg.role === 'agent' ? renderMarkdown(msg.text) : <p className="text-sm font-sans">{msg.text}</p>}
                <p className={`text-xs mt-2 ${msg.role === 'user' ? 'text-primary-foreground/60' : 'text-muted-foreground'}`}>{msg.timestamp}</p>
              </div>
              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center shrink-0 mt-0.5">
                  <FiUser className="w-4 h-4 text-accent-foreground" />
                </div>
              )}
            </div>
          ))
        )}
        {insightLoading && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <FiBarChart2 className="w-4 h-4 text-primary" />
            </div>
            <div className="px-4 py-3 bg-card border border-border rounded-lg">
              <div className="flex gap-1.5">
                <div className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" />
                <div className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '0.1s' }} />
                <div className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '0.2s' }} />
              </div>
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Input Bar */}
      <div className="border-t border-border p-4 bg-card">
        <div className="flex gap-3">
          <input type="text" placeholder="Ask about your call data..." value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendInsightQuery(chatInput) } }} disabled={insightLoading} className="flex-1 px-4 py-2.5 bg-background border border-border rounded-lg text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50" />
          <button onClick={() => sendInsightQuery(chatInput)} disabled={insightLoading || !chatInput.trim()} className="px-4 py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
            <FiSend className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )

  // Settings
  const renderSettings = () => (
    <div className="flex gap-6 h-full">
      {/* Settings Tabs */}
      <div className="w-48 shrink-0 space-y-1">
        {([
          { key: 'business' as SettingsTab, label: 'Business Info', icon: <FiHome className="w-4 h-4" /> },
          { key: 'services' as SettingsTab, label: 'Services', icon: <FiList className="w-4 h-4" /> },
          { key: 'faqs' as SettingsTab, label: 'FAQs', icon: <FiMessageSquare className="w-4 h-4" /> },
          { key: 'greeting' as SettingsTab, label: 'Greeting Script', icon: <FiEdit2 className="w-4 h-4" /> },
          { key: 'kb' as SettingsTab, label: 'Knowledge Base', icon: <FiUpload className="w-4 h-4" /> },
        ]).map(tab => (
          <button key={tab.key} onClick={() => setSettingsTab(tab.key)} className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-sans transition-colors ${settingsTab === tab.key ? 'bg-primary text-primary-foreground' : 'text-foreground/70 hover:bg-muted'}`}>
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Settings Content */}
      <div className="flex-1 bg-card border border-border rounded-lg p-6 overflow-y-auto">
        {saveMessage && (
          <div className="mb-4 flex items-center gap-2 px-3 py-2 bg-green-50 text-green-700 rounded-lg text-sm font-sans border border-green-200">
            <FiCheck className="w-4 h-4 shrink-0" /> {saveMessage}
          </div>
        )}

        {settingsTab === 'business' && (
          <div className="space-y-5">
            <h3 className="font-serif font-semibold text-foreground text-lg">Business Information</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-sans text-muted-foreground mb-1.5 uppercase tracking-wide">Business Name</label>
                <input type="text" value={businessInfo.name} onChange={(e) => setBusinessInfo(prev => ({ ...prev, name: e.target.value }))} placeholder="Your business name" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="block text-xs font-sans text-muted-foreground mb-1.5 uppercase tracking-wide">Phone Number</label>
                <input type="text" value={businessInfo.phone} onChange={(e) => setBusinessInfo(prev => ({ ...prev, phone: e.target.value }))} placeholder="+1 (555) 000-0000" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-sans text-muted-foreground mb-1.5 uppercase tracking-wide">Business Hours</label>
                <input type="text" value={businessInfo.hours} onChange={(e) => setBusinessInfo(prev => ({ ...prev, hours: e.target.value }))} placeholder="Mon-Fri 9 AM - 6 PM" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-sans text-muted-foreground mb-1.5 uppercase tracking-wide">Address</label>
                <input type="text" value={businessInfo.address} onChange={(e) => setBusinessInfo(prev => ({ ...prev, address: e.target.value }))} placeholder="123 Main St, City, State ZIP" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
            </div>
            <button onClick={handleSave} className="px-5 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm font-sans">Save Changes</button>
          </div>
        )}

        {settingsTab === 'services' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-semibold text-foreground text-lg">Services & Pricing</h3>
              <button onClick={addService} className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-sm font-sans hover:bg-primary/90 transition-colors">
                <FiPlus className="w-3.5 h-3.5" /> Add Service
              </button>
            </div>
            {services.length === 0 ? (
              <div className="text-center py-10">
                <FiList className="w-8 h-8 mx-auto text-muted-foreground/40 mb-2" />
                <p className="text-sm text-muted-foreground font-sans">No services added yet. Click "Add Service" to start.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {services.map(service => (
                  <div key={service.id} className="border border-border rounded-lg p-4 bg-background">
                    <div className="flex gap-3">
                      <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-3">
                        <input type="text" value={service.name} onChange={(e) => updateService(service.id, 'name', e.target.value)} placeholder="Service name" className="px-3 py-2 bg-card border border-border rounded-lg text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
                        <input type="text" value={service.price} onChange={(e) => updateService(service.id, 'price', e.target.value)} placeholder="Price" className="px-3 py-2 bg-card border border-border rounded-lg text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
                        <input type="text" value={service.description} onChange={(e) => updateService(service.id, 'description', e.target.value)} placeholder="Description" className="px-3 py-2 bg-card border border-border rounded-lg text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
                      </div>
                      <button onClick={() => removeService(service.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors shrink-0">
                        <FiTrash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <button onClick={handleSave} className="px-5 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm font-sans">Save Changes</button>
          </div>
        )}

        {settingsTab === 'faqs' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-semibold text-foreground text-lg">Frequently Asked Questions</h3>
              <button onClick={addFAQ} className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-sm font-sans hover:bg-primary/90 transition-colors">
                <FiPlus className="w-3.5 h-3.5" /> Add FAQ
              </button>
            </div>
            {faqs.length === 0 ? (
              <div className="text-center py-10">
                <FiMessageSquare className="w-8 h-8 mx-auto text-muted-foreground/40 mb-2" />
                <p className="text-sm text-muted-foreground font-sans">No FAQs added yet. Click "Add FAQ" to start.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {faqs.map(faq => (
                  <div key={faq.id} className="border border-border rounded-lg p-4 bg-background">
                    <div className="flex gap-3">
                      <div className="flex-1 space-y-2">
                        <input type="text" value={faq.question} onChange={(e) => updateFAQ(faq.id, 'question', e.target.value)} placeholder="Question" className="w-full px-3 py-2 bg-card border border-border rounded-lg text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
                        <textarea value={faq.answer} onChange={(e) => updateFAQ(faq.id, 'answer', e.target.value)} placeholder="Answer" rows={2} className="w-full px-3 py-2 bg-card border border-border rounded-lg text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none" />
                      </div>
                      <button onClick={() => removeFAQ(faq.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors shrink-0 self-start">
                        <FiTrash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <button onClick={handleSave} className="px-5 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm font-sans">Save Changes</button>
          </div>
        )}

        {settingsTab === 'greeting' && (
          <div className="space-y-5">
            <h3 className="font-serif font-semibold text-foreground text-lg">Greeting Script</h3>
            <p className="text-sm text-muted-foreground font-sans">Customize the greeting your AI receptionist uses when answering calls.</p>
            <textarea value={greetingScript} onChange={(e) => setGreetingScript(e.target.value)} placeholder="Good [morning/afternoon]! Thank you for calling [business name]. How can I help you today?" rows={6} className="w-full px-4 py-3 bg-background border border-border rounded-lg text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none leading-relaxed" />
            {greetingScript && (
              <div className="bg-muted/30 border border-border rounded-lg p-4">
                <p className="text-xs font-sans text-muted-foreground uppercase tracking-wide mb-2">Preview</p>
                <p className="text-sm font-sans text-foreground italic leading-relaxed">{greetingScript}</p>
              </div>
            )}
            <button onClick={handleSave} className="px-5 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm font-sans">Save Changes</button>
          </div>
        )}

        {settingsTab === 'kb' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-semibold text-foreground text-lg">Knowledge Base</h3>
              <div className="flex items-center gap-2">
                <input type="file" ref={fileInputRef} onChange={handleKBUpload} accept=".pdf,.docx,.txt" className="hidden" />
                <button onClick={() => fileInputRef.current?.click()} disabled={kbUploading} className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-sm font-sans hover:bg-primary/90 transition-colors disabled:opacity-50">
                  {kbUploading ? (
                    <><div className="w-3.5 h-3.5 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" /> Uploading...</>
                  ) : (
                    <><FiUpload className="w-3.5 h-3.5" /> Upload Document</>
                  )}
                </button>
              </div>
            </div>
            <p className="text-sm text-muted-foreground font-sans">Upload PDF, DOCX, or TXT files to train your AI receptionist with business information.</p>

            {kbMessage && (
              <div className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-sans border ${kbMessage.includes('success') || kbMessage.includes('deleted') ? 'bg-green-50 text-green-700 border-green-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                {kbMessage.includes('success') || kbMessage.includes('deleted') ? <FiCheck className="w-4 h-4 shrink-0" /> : <FiAlertCircle className="w-4 h-4 shrink-0" />}
                {kbMessage}
              </div>
            )}

            {kbLoading ? (
              <div className="text-center py-10">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                <p className="text-sm text-muted-foreground font-sans">Loading documents...</p>
              </div>
            ) : kbDocuments.length === 0 ? (
              <div className="text-center py-10 border border-dashed border-border rounded-lg">
                <FiUpload className="w-8 h-8 mx-auto text-muted-foreground/40 mb-2" />
                <p className="text-sm text-muted-foreground font-sans">No documents uploaded yet. Upload files to train your receptionist.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {kbDocuments.map((doc, i) => (
                  <div key={doc?.id || i} className="flex items-center justify-between px-4 py-3 bg-background border border-border rounded-lg">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                        <FiDownload className="w-3.5 h-3.5 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-sans text-foreground truncate">{doc?.fileName || 'Unknown file'}</p>
                        <p className="text-xs text-muted-foreground font-sans">{doc?.fileType?.toUpperCase() || 'File'} {doc?.status ? `-- ${doc.status}` : ''}</p>
                      </div>
                    </div>
                    <button onClick={() => { if (doc?.fileName) handleKBDelete(doc.fileName) }} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors shrink-0">
                      <FiTrash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Sidebar */}
      <aside className={`${sidebarCollapsed ? 'w-16' : 'w-56'} shrink-0 border-r border-border bg-card flex flex-col transition-all duration-300`}>
        {/* Logo */}
        <div className="px-4 py-5 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center shrink-0">
              <FiPhone className="w-4 h-4 text-primary-foreground" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <h1 className="font-serif font-semibold text-foreground text-sm leading-tight truncate">VoiceReceptionist</h1>
                <p className="text-xs text-muted-foreground font-sans">AI</p>
              </div>
            )}
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          <NavItem icon={<FiHome className="w-4 h-4" />} label="Dashboard" active={screen === 'dashboard'} onClick={() => setScreen('dashboard')} collapsed={sidebarCollapsed} />
          <NavItem icon={<FiList className="w-4 h-4" />} label="Call History" active={screen === 'history'} onClick={() => setScreen('history')} collapsed={sidebarCollapsed} />
          <NavItem icon={<FiBarChart2 className="w-4 h-4" />} label="Call Insights" active={screen === 'insights'} onClick={() => setScreen('insights')} collapsed={sidebarCollapsed} />
          <NavItem icon={<FiSettings className="w-4 h-4" />} label="Settings" active={screen === 'settings'} onClick={() => setScreen('settings')} collapsed={sidebarCollapsed} />
        </nav>

        {/* Collapse Toggle */}
        <div className="px-3 py-3 border-t border-border">
          <button onClick={() => setSidebarCollapsed(prev => !prev)} className="w-full flex items-center justify-center gap-2 px-3 py-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors text-xs font-sans">
            <FiChevronRight className={`w-4 h-4 transition-transform ${sidebarCollapsed ? '' : 'rotate-180'}`} />
            {!sidebarCollapsed && <span>Collapse</span>}
          </button>
        </div>

        {/* Agent Status */}
        {!sidebarCollapsed && (
          <div className="px-3 pb-4 space-y-2">
            <p className="text-xs font-sans text-muted-foreground uppercase tracking-wide px-1">Agents</p>
            <div className={`px-2.5 py-2 rounded-lg text-xs font-sans border ${activeAgentId === VOICE_AGENT_ID ? 'border-green-200 bg-green-50' : 'border-border bg-background'}`}>
              <div className="flex items-center gap-2">
                <span className={`w-1.5 h-1.5 rounded-full ${activeAgentId === VOICE_AGENT_ID ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/40'}`} />
                <span className="text-foreground/80 truncate">Voice Receptionist</span>
              </div>
            </div>
            <div className={`px-2.5 py-2 rounded-lg text-xs font-sans border ${activeAgentId === CHAT_AGENT_ID ? 'border-green-200 bg-green-50' : 'border-border bg-background'}`}>
              <div className="flex items-center gap-2">
                <span className={`w-1.5 h-1.5 rounded-full ${activeAgentId === CHAT_AGENT_ID ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/40'}`} />
                <span className="text-foreground/80 truncate">Call Insights</span>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className="h-14 border-b border-border bg-card flex items-center justify-between px-6 shrink-0">
          <div className="flex items-center gap-3">
            <h2 className="font-serif font-semibold text-foreground">
              {screen === 'dashboard' ? 'Dashboard' : screen === 'history' ? 'Call History' : screen === 'insights' ? 'Call Insights' : 'Settings'}
            </h2>
            {voiceStatus === 'connected' && (
              <span className="flex items-center gap-1.5 text-xs font-sans text-green-700 bg-green-50 border border-green-200 px-2.5 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" /> Call Active -- {formatCallDuration(callDuration)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-4">
            {/* Activity Panel Toggle */}
            <button onClick={() => setShowActivityPanel(prev => !prev)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-sans transition-colors ${showActivityPanel ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}>
              <FiActivity className="w-3.5 h-3.5" />
              {!showActivityPanel && 'Activity'}
            </button>
            {/* Sample Data Toggle */}
            <label className="flex items-center gap-2 cursor-pointer">
              <span className="text-xs font-sans text-muted-foreground">Sample Data</span>
              <div className="relative">
                <input type="checkbox" checked={sampleData} onChange={() => setSampleData(prev => !prev)} className="sr-only peer" />
                <div className="w-9 h-5 bg-muted rounded-full peer-checked:bg-primary transition-colors" />
                <div className="absolute left-0.5 top-0.5 w-4 h-4 bg-white rounded-full transition-transform peer-checked:translate-x-4 shadow-sm" />
              </div>
            </label>
          </div>
        </header>

        {/* Content Area */}
        <div className="flex-1 flex overflow-hidden">
          <main className={`flex-1 overflow-y-auto p-6 ${screen === 'insights' ? 'p-0 flex flex-col' : ''}`}>
            {screen === 'dashboard' && renderDashboard()}
            {screen === 'history' && renderHistory()}
            {screen === 'insights' && renderInsights()}
            {screen === 'settings' && renderSettings()}
          </main>

          {/* Agent Activity Panel */}
          {showActivityPanel && (
            <aside className="w-80 border-l border-border shrink-0 overflow-hidden">
              <AgentActivityPanel
                isConnected={agentActivity.isConnected}
                events={agentActivity.events}
                thinkingEvents={agentActivity.thinkingEvents}
                lastThinkingMessage={agentActivity.lastThinkingMessage}
                activeAgentId={agentActivity.activeAgentId}
                activeAgentName={agentActivity.activeAgentName}
                isProcessing={agentActivity.isProcessing}
                className="h-full rounded-none border-0"
              />
            </aside>
          )}
        </div>
      </div>
    </div>
  )
}
