import { useEffect, useMemo, useState } from 'react'
import {
  Bell,
  CalendarDays,
  Check,
  ChevronRight,
  CirclePlus,
  Clock3,
  House,
  Package,
  Pencil,
  Pill,
  Plus,
  ReceiptText,
  Settings,
  X,
} from 'lucide-react'
import { addDays, differenceInCalendarDays, format, startOfDay } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import './App.css'

type Tab = 'inicio' | 'remedios' | 'agenda' | 'receitas'

type Medicine = {
  id: string
  name: string
  detail: string
  stock: number
  dailyDose: number
  stockUpdatedAt?: string
  times: string[]
  color: 'purple' | 'coral' | 'blue' | 'green'
}

type Prescription = {
  id: string
  doctor: string
  issuedAt: string
  validDays: number
  usedAt?: string
}

const today = startOfDay(new Date())
const dateKey = (date: Date) => format(date, 'yyyy-MM-dd')
const formatNumber = (value: number) =>
  new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value)
const parseNumber = (value: string) => Number(value.replace(',', '.'))

const defaultMedicines: Medicine[] = [
  {
    id: 'vitamina-d',
    name: 'Vitamina D',
    detail: '1.000 UI · cápsula',
    stock: 60,
    dailyDose: 2,
    stockUpdatedAt: dateKey(today),
    times: ['08:00', '21:00'],
    color: 'purple',
  },
  {
    id: 'omega-3',
    name: 'Ômega 3',
    detail: '1 g · cápsula',
    stock: 42,
    dailyDose: 3.5,
    stockUpdatedAt: dateKey(today),
    times: ['08:00', '14:00', '21:00'],
    color: 'coral',
  },
]

const defaultPrescriptions: Prescription[] = [
  {
    id: 'receita-1',
    doctor: 'Dra. Marina Lopes',
    issuedAt: dateKey(addDays(today, -4)),
    validDays: 30,
    usedAt: dateKey(addDays(today, -4)),
  },
]

function useStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key)
      return stored ? JSON.parse(stored) : initial
    } catch {
      return initial
    }
  })

  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value])
  return [value, setValue] as const
}

function currentStock(medicine: Medicine) {
  if (!medicine.stockUpdatedAt) return medicine.stock
  const updatedAt = startOfDay(new Date(`${medicine.stockUpdatedAt}T12:00:00`))
  const elapsedDays = Math.max(0, differenceInCalendarDays(today, updatedAt))
  return Math.max(0, medicine.stock - elapsedDays * medicine.dailyDose)
}

function endDateFor(medicine: Medicine) {
  if (medicine.dailyDose <= 0) return today
  return addDays(today, Math.floor(currentStock(medicine) / medicine.dailyDose))
}

async function scheduleStockNotifications(medicines: Medicine[], askPermission = false) {
  if (!Capacitor.isNativePlatform()) return
  let permission = await LocalNotifications.checkPermissions()
  if (permission.display !== 'granted' && askPermission) {
    permission = await LocalNotifications.requestPermissions()
  }
  if (permission.display !== 'granted') return

  const pending = await LocalNotifications.getPending()
  const stockIds = pending.notifications
    .filter((notification) => notification.extra?.kind === 'stock')
    .map((notification) => notification.id)
  if (stockIds.length) await LocalNotifications.cancel({ notifications: stockIds.map((id) => ({ id })) })

  const notifications = medicines.flatMap((medicine, medicineIndex) =>
    [7, 3].flatMap((daysBefore, alertIndex) => {
      const at = addDays(endDateFor(medicine), -daysBefore)
      at.setHours(9, 0, 0, 0)
      if (at <= new Date()) return []
      return [{
        id: 1000 + medicineIndex * 10 + alertIndex,
        title: daysBefore === 3 ? 'Estoque quase no fim' : 'Hora de planejar a compra',
        body: `${medicine.name} termina em ${daysBefore} dias.`,
        schedule: { at },
        extra: { kind: 'stock', medicineId: medicine.id },
      }]
    }),
  )
  if (notifications.length) await LocalNotifications.schedule({ notifications })
}

function App() {
  const [tab, setTab] = useState<Tab>('inicio')
  const [medicines, setMedicines] = useStoredState('medclock-medicines', defaultMedicines)
  const [prescriptions, setPrescriptions] = useStoredState(
    'medclock-prescriptions',
    defaultPrescriptions,
  )
  const [modal, setModal] = useState<'medicine' | 'stock' | 'edit' | 'prescription' | null>(null)
  const [selectedId, setSelectedId] = useState(defaultMedicines[0].id)
  const [toast, setToast] = useState('')

  const showToast = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2400)
  }

  const nextEvents = useMemo(
    () =>
      medicines
        .map((medicine) => ({
          medicine,
          endDate: endDateFor(medicine),
          days: differenceInCalendarDays(endDateFor(medicine), today),
        }))
        .sort((a, b) => a.days - b.days),
    [medicines],
  )

  useEffect(() => {
    if (medicines.some((medicine) => !medicine.stockUpdatedAt)) {
      setMedicines((items) =>
        items.map((item) =>
          item.stockUpdatedAt ? item : { ...item, stockUpdatedAt: dateKey(today) },
        ),
      )
    }
  }, [medicines, setMedicines])

  useEffect(() => {
    void scheduleStockNotifications(medicines)
  }, [medicines])

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setTab('inicio')} aria-label="Ir para início">
          <span className="brand-mark"><Pill size={20} /></span>
          <span>MedClock</span>
        </button>
        <div className="top-actions">
          <button className="icon-button notification" aria-label="Notificações">
            <Bell size={20} />
            <span />
          </button>
          <button className="avatar" aria-label="Perfil">FC</button>
        </div>
      </header>

      <main>
        {tab === 'inicio' && (
          <Home
            medicines={medicines}
            prescriptions={prescriptions}
            events={nextEvents}
            onAdd={() => setModal('medicine')}
            onStock={(id) => {
              setSelectedId(id)
              setModal('stock')
            }}
            onEdit={(id) => {
              setSelectedId(id)
              setModal('edit')
            }}
            onNavigate={setTab}
          />
        )}
        {tab === 'remedios' && (
          <Medicines
            medicines={medicines}
            onAdd={() => setModal('medicine')}
            onStock={(id) => {
              setSelectedId(id)
              setModal('stock')
            }}
            onEdit={(id) => {
              setSelectedId(id)
              setModal('edit')
            }}
          />
        )}
        {tab === 'agenda' && <Agenda events={nextEvents} />}
        {tab === 'receitas' && (
          <Prescriptions
            prescriptions={prescriptions}
            onAdd={() => setModal('prescription')}
            onUse={(id) => {
              setPrescriptions((items) =>
                items.map((item) =>
                  item.id === id ? { ...item, usedAt: dateKey(today) } : item,
                ),
              )
              showToast('Uso da receita registrado')
            }}
          />
        )}
      </main>

      <nav className="bottom-nav" aria-label="Navegação principal">
        <NavButton active={tab === 'inicio'} icon={<House />} label="Início" onClick={() => setTab('inicio')} />
        <NavButton active={tab === 'remedios'} icon={<Pill />} label="Remédios" onClick={() => setTab('remedios')} />
        <button className="quick-add" onClick={() => setModal('medicine')} aria-label="Cadastrar remédio"><Plus /></button>
        <NavButton active={tab === 'agenda'} icon={<CalendarDays />} label="Agenda" onClick={() => setTab('agenda')} />
        <NavButton active={tab === 'receitas'} icon={<ReceiptText />} label="Receitas" onClick={() => setTab('receitas')} />
      </nav>

      {modal === 'medicine' && (
        <MedicineModal
          onClose={() => setModal(null)}
          onSave={(medicine) => {
            setMedicines((items) => [...items, medicine])
            setModal(null)
            showToast('Remédio cadastrado')
          }}
        />
      )}
      {modal === 'stock' && (
        <StockModal
          medicine={medicines.find((item) => item.id === selectedId)!}
          onClose={() => setModal(null)}
          onSave={(amount) => {
            setMedicines((items) => {
              const updated = items.map((item) =>
                item.id === selectedId
                  ? { ...item, stock: currentStock(item) + amount, stockUpdatedAt: dateKey(today) }
                  : item,
              )
              void scheduleStockNotifications(updated, true)
              return updated
            })
            setModal(null)
            showToast('Estoque atualizado')
          }}
        />
      )}
      {modal === 'edit' && (
        <EditMedicineModal
          medicine={medicines.find((item) => item.id === selectedId)!}
          onClose={() => setModal(null)}
          onSave={(changes) => {
            setMedicines((items) =>
              items.map((item) =>
                item.id === selectedId
                  ? { ...item, ...changes, stockUpdatedAt: dateKey(today) }
                  : item,
              ),
            )
            setModal(null)
            showToast('Remédio atualizado')
          }}
        />
      )}
      {modal === 'prescription' && (
        <PrescriptionModal
          onClose={() => setModal(null)}
          onSave={(prescription) => {
            setPrescriptions((items) => [...items, prescription])
            setModal(null)
            showToast('Receita cadastrada')
          }}
        />
      )}
      {toast && <div className="toast"><Check size={18} />{toast}</div>}
    </div>
  )
}

function Home({
  medicines,
  prescriptions,
  events,
  onAdd,
  onStock,
  onEdit,
  onNavigate,
}: {
  medicines: Medicine[]
  prescriptions: Prescription[]
  events: { medicine: Medicine; endDate: Date; days: number }[]
  onAdd: () => void
  onStock: (id: string) => void
  onEdit: (id: string) => void
  onNavigate: (tab: Tab) => void
}) {
  const next = events[0]
  const activePrescription = prescriptions[0]
  const reuseDate = activePrescription?.usedAt
    ? addDays(new Date(`${activePrescription.usedAt}T12:00:00`), activePrescription.validDays)
    : null

  return (
    <>
      <section className="welcome">
        <div>
          <p className="eyebrow">{format(today, "EEEE, d 'de' MMMM", { locale: ptBR })}</p>
          <h1>Olá <span>👋</span></h1>
          <p>Seu tratamento está em dia. Continue assim.</p>
        </div>
        <button className="secondary desktop-only"><Settings size={18} /> Preferências</button>
      </section>

      {next && next.days <= 14 && (
        <section className="attention-card">
          <div className="attention-icon"><Package /></div>
          <div className="attention-copy">
            <span className="tag">ATENÇÃO AO ESTOQUE</span>
            <h2>{next.medicine.name} termina em {next.days} dias</h2>
            <p>Seu estoque atual vai até {format(next.endDate, "d 'de' MMMM", { locale: ptBR })}.</p>
          </div>
          <button onClick={() => onStock(next.medicine.id)}>Registrar compra <ChevronRight size={18} /></button>
        </section>
      )}

      <div className="dashboard-grid">
        <section>
          <div className="section-heading">
            <div><h2>Meus remédios</h2><p>Acompanhe seu estoque diário</p></div>
            <button className="text-button" onClick={() => onNavigate('remedios')}>Ver todos <ChevronRight size={16} /></button>
          </div>
          <div className="medicine-list">
            {medicines.map((medicine) => {
              const stock = currentStock(medicine)
              const days = Math.floor(stock / medicine.dailyDose)
              const percentage = Math.min(100, (days / 30) * 100)
              return (
                <article className="medicine-card" key={medicine.id}>
                  <div className={`medicine-icon ${medicine.color}`}><Pill /></div>
                  <div className="medicine-info">
                    <div className="medicine-title">
                      <div><h3>{medicine.name}</h3><p>{medicine.detail}</p></div>
                      <strong>{formatNumber(stock)} <small>un.</small></strong>
                    </div>
                    <div className="progress"><span style={{ width: `${percentage}%` }} /></div>
                    <div className="medicine-meta">
                      <span><Clock3 size={15} /> {formatNumber(medicine.dailyDose)} por dia</span>
                      <span className={days <= 14 ? 'warning-text' : ''}>{days} dias restantes</span>
                    </div>
                  </div>
                  <button className="dose-button" onClick={() => onEdit(medicine.id)}><Pencil size={14} /> Ajustar</button>
                </article>
              )
            })}
            <button className="add-card" onClick={onAdd}><CirclePlus /> Cadastrar outro remédio</button>
          </div>
        </section>

        <aside>
          <div className="section-heading"><div><h2>Próximos eventos</h2><p>Não deixe nada passar</p></div></div>
          <div className="events-card">
            {next && (
              <div className="event-row">
                <div className="date-box coral"><strong>{format(addDays(next.endDate, -7), 'dd')}</strong><span>{format(addDays(next.endDate, -7), 'MMM', { locale: ptBR })}</span></div>
                <div><span className="event-kind">LEMBRETE DE ESTOQUE</span><h3>Comprar {next.medicine.name}</h3><p>Estoque termina 7 dias depois</p></div>
              </div>
            )}
            {reuseDate && (
              <div className="event-row">
                <div className="date-box purple"><strong>{format(reuseDate, 'dd')}</strong><span>{format(reuseDate, 'MMM', { locale: ptBR })}</span></div>
                <div><span className="event-kind">RECEITA MÉDICA</span><h3>Receita disponível novamente</h3><p>Janela de {activePrescription.validDays} dias</p></div>
              </div>
            )}
            <button className="full-link" onClick={() => onNavigate('agenda')}>Ver agenda completa <ChevronRight size={17} /></button>
          </div>
        </aside>
      </div>
    </>
  )
}

function Medicines({ medicines, onAdd, onStock, onEdit }: { medicines: Medicine[]; onAdd: () => void; onStock: (id: string) => void; onEdit: (id: string) => void }) {
  return (
    <Page title="Meus remédios" subtitle="Estoque e consumo calculados automaticamente" action={<button className="primary" onClick={onAdd}><Plus size={18} /> Novo remédio</button>}>
      <div className="catalog-grid">
        {medicines.map((medicine) => {
          const stock = currentStock(medicine)
          const days = Math.floor(stock / medicine.dailyDose)
          return (
            <article className="catalog-card" key={medicine.id}>
              <div className={`medicine-icon large ${medicine.color}`}><Pill /></div>
              <div><h2>{medicine.name}</h2><p>{medicine.detail}</p></div>
              <div className="stat-pair"><span><small>Em estoque</small><strong>{formatNumber(stock)} un.</strong></span><span><small>Duração estimada</small><strong>{days} dias</strong></span></div>
              <p className="ends-at">Termina em <b>{format(endDateFor(medicine), "d 'de' MMMM", { locale: ptBR })}</b></p>
              <div className="card-actions"><button className="secondary" onClick={() => onEdit(medicine.id)}><Pencil size={17} /> Ajustar</button><button className="primary" onClick={() => onStock(medicine.id)}><Package size={17} /> Compra</button></div>
            </article>
          )
        })}
      </div>
    </Page>
  )
}

function Agenda({ events }: { events: { medicine: Medicine; endDate: Date; days: number }[] }) {
  return (
    <Page title="Agenda" subtitle="Alertas calculados a partir do seu estoque">
      <div className="timeline">
        {events.flatMap(({ medicine, endDate }) => [
          { date: addDays(endDate, -7), title: `Comprar ${medicine.name}`, detail: 'Faltam 7 dias para o estoque terminar', tone: 'purple' },
          { date: addDays(endDate, -3), title: `Último aviso: ${medicine.name}`, detail: 'Faltam 3 dias para o estoque terminar', tone: 'coral' },
          { date: endDate, title: `Fim do estoque de ${medicine.name}`, detail: 'Previsão baseada no consumo diário', tone: 'dark' },
        ]).sort((a, b) => a.date.getTime() - b.date.getTime()).map((event, index) => (
          <article className="timeline-item" key={`${event.title}-${index}`}>
            <div className={`date-box ${event.tone}`}><strong>{format(event.date, 'dd')}</strong><span>{format(event.date, 'MMM', { locale: ptBR })}</span></div>
            <div><span className="event-kind">{format(event.date, 'EEEE', { locale: ptBR })}</span><h3>{event.title}</h3><p>{event.detail}</p></div>
          </article>
        ))}
      </div>
    </Page>
  )
}

function Prescriptions({ prescriptions, onAdd, onUse }: { prescriptions: Prescription[]; onAdd: () => void; onUse: (id: string) => void }) {
  return (
    <Page title="Receitas" subtitle="Aproveite melhor cada janela de compra" action={<button className="primary" onClick={onAdd}><Plus size={18} /> Nova receita</button>}>
      <div className="prescription-list">
        {prescriptions.map((item) => {
          const issued = new Date(`${item.issuedAt}T12:00:00`)
          const expires = addDays(issued, item.validDays)
          const reuse = item.usedAt ? addDays(new Date(`${item.usedAt}T12:00:00`), item.validDays) : null
          return (
            <article className="prescription-card" key={item.id}>
              <div className="receipt-icon"><ReceiptText /></div>
              <div className="prescription-main">
                <span className="tag">RECEITA DE {item.validDays} DIAS</span>
                <h2>{item.doctor}</h2>
                <p>Emitida em {format(issued, 'dd/MM/yyyy')} · válida até {format(expires, 'dd/MM/yyyy')}</p>
                {reuse && <div className="reuse-note"><CalendarDays size={18} /><span>Melhor data para usar novamente<strong>{format(reuse, "d 'de' MMMM", { locale: ptBR })}</strong></span></div>}
              </div>
              <button className="secondary" onClick={() => onUse(item.id)}>Registrar uso</button>
            </article>
          )
        })}
      </div>
    </Page>
  )
}

function Page({ title, subtitle, action, children }: { title: string; subtitle: string; action?: React.ReactNode; children: React.ReactNode }) {
  return <><section className="page-header"><div><h1>{title}</h1><p>{subtitle}</p></div>{action}</section>{children}</>
}

function NavButton({ active, icon, label, onClick }: { active: boolean; icon: React.ReactNode; label: string; onClick: () => void }) {
  return <button className={active ? 'active' : ''} onClick={onClick}>{icon}<span>{label}</span></button>
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className="modal"><div className="modal-head"><h2>{title}</h2><button className="icon-button" onClick={onClose}><X /></button></div>{children}</section></div>
}

function MedicineModal({ onClose, onSave }: { onClose: () => void; onSave: (medicine: Medicine) => void }) {
  const [name, setName] = useState('')
  const [detail, setDetail] = useState('')
  const [stock, setStock] = useState('30')
  const [dose, setDose] = useState('1')
  return <Modal title="Cadastrar remédio" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); onSave({ id: crypto.randomUUID(), name, detail: detail || 'comprimido', stock: parseNumber(stock), dailyDose: parseNumber(dose), stockUpdatedAt: dateKey(today), times: [], color: 'blue' }) }}>
    <label>Nome<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Vitamina D" /></label>
    <label>Apresentação<input value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Ex.: 1.000 UI · cápsula" /></label>
    <div className="form-row"><label>Estoque inicial<input required inputMode="decimal" value={stock} onChange={(e) => setStock(e.target.value)} /></label><label>Comprimidos por dia<input required inputMode="decimal" value={dose} onChange={(e) => setDose(e.target.value)} placeholder="3,5" /></label></div>
    <p className="form-hint">Você pode usar vírgula para doses fracionadas, como 3,5.</p>
    <button className="primary full" type="submit">Salvar remédio</button>
  </form></Modal>
}

function StockModal({ medicine, onClose, onSave }: { medicine: Medicine; onClose: () => void; onSave: (amount: number) => void }) {
  const [amount, setAmount] = useState('30')
  const parsed = parseNumber(amount) || 0
  const stock = currentStock(medicine)
  const newDays = Math.floor((stock + parsed) / medicine.dailyDose)
  return <Modal title="Registrar compra" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); onSave(parsed) }}>
    <div className="modal-medicine"><div className={`medicine-icon ${medicine.color}`}><Pill /></div><div><h3>{medicine.name}</h3><p>Estoque atual: {formatNumber(stock)} unidades</p></div></div>
    <label>Quantidade comprada<input autoFocus required inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
    <div className="calculation"><span>Novo estoque: <b>{formatNumber(stock + parsed)} un.</b></span><span>Duração: <b>{newDays} dias</b></span></div>
    <button className="primary full" type="submit"><Package size={18} /> Atualizar estoque</button>
  </form></Modal>
}

function EditMedicineModal({ medicine, onClose, onSave }: { medicine: Medicine; onClose: () => void; onSave: (changes: Pick<Medicine, 'stock' | 'dailyDose'>) => void }) {
  const [stock, setStock] = useState(formatNumber(currentStock(medicine)))
  const [dose, setDose] = useState(formatNumber(medicine.dailyDose))
  return <Modal title={`Ajustar ${medicine.name}`} onClose={onClose}><form onSubmit={(event) => {
    event.preventDefault()
    onSave({ stock: parseNumber(stock), dailyDose: parseNumber(dose) })
  }}>
    <p className="form-hint">O estoque exibido já considera o consumo automático desde o último ajuste.</p>
    <div className="form-row">
      <label>Estoque atual<input autoFocus required min="0" inputMode="decimal" value={stock} onChange={(event) => setStock(event.target.value)} /></label>
      <label>Comprimidos por dia<input required min="0.1" inputMode="decimal" value={dose} onChange={(event) => setDose(event.target.value)} /></label>
    </div>
    <button className="primary full" type="submit">Salvar ajustes</button>
  </form></Modal>
}

function PrescriptionModal({ onClose, onSave }: { onClose: () => void; onSave: (item: Prescription) => void }) {
  const [doctor, setDoctor] = useState('')
  const [issuedAt, setIssuedAt] = useState(dateKey(today))
  const [validDays, setValidDays] = useState('30')
  return <Modal title="Cadastrar receita" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); onSave({ id: crypto.randomUUID(), doctor, issuedAt, validDays: Number(validDays) }) }}>
    <label>Médico(a) ou clínica<input required value={doctor} onChange={(e) => setDoctor(e.target.value)} placeholder="Ex.: Dra. Marina Lopes" /></label>
    <div className="form-row"><label>Data de emissão<input type="date" required value={issuedAt} onChange={(e) => setIssuedAt(e.target.value)} /></label><label>Validade em dias<input type="number" min="1" required value={validDays} onChange={(e) => setValidDays(e.target.value)} /></label></div>
    <button className="primary full" type="submit">Salvar receita</button>
  </form></Modal>
}

export default App
