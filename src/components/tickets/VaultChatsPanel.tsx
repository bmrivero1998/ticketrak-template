import { useEffect, useMemo, useState } from 'react'
import { getMyChats, type Aclaracion } from '@/services/api'
import { Spinner } from '../ui/Spinner'
import { VendorChatModal } from './VendorChatModal'

const targetTypeLabels: Record<string, string> = {
  TICKET_INQUIRY: 'Duda sobre un boleto',
  TICKET_REFUND: 'Reembolso de boleto',
  ORDER_INQUIRY: 'Duda sobre un producto',
  ORDER_REFUND: 'Reembolso de producto',
}

function targetTypeLabel(targetType: string) {
  const prefix = targetType.split(':')[0] ?? targetType
  return targetTypeLabels[prefix] || 'Conversación'
}

export function VaultChatsPanel() {
  const [chats, setChats] = useState<Aclaracion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<'OPEN' | 'ALL'>('OPEN')
  const [activeChatUuid, setActiveChatUuid] = useState<string | null>(null)

  const loadChats = async () => {
    setLoading(true)
    setError(null)
    try {
      setChats(await getMyChats())
    } catch (err: any) {
      setError(err?.message || 'Revisa tu conexión e intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadChats()
  }, [])

  const filteredChats = useMemo(() => {
    const list = filter === 'OPEN' ? chats.filter((c) => c.status === 'OPEN') : chats
    return [...list].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
  }, [chats, filter])

  if (loading) {
    return (
      <div className="tk-vault-loading" role="status">
        <Spinner size={40} />
        <p>Cargando tus mensajes…</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="tk-empty" role="alert">
        <h2>No pudimos cargar tus mensajes</h2>
        <p>{error}</p>
        <div className="tk-empty__actions">
          <button type="button" onClick={loadChats} className="tk-btn tk-btn--primary">
            Intentar de nuevo
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <style>{`
        .tk-chats { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-3); }
        .tk-chat-item {
          width: 100%; display: grid; gap: var(--sp-1);
          padding: var(--sp-3) var(--sp-4);
          background: var(--surface-1); color: var(--text);
          border: 1px solid var(--line); border-radius: var(--r-control);
          font: inherit; text-align: left; cursor: pointer;
          transition: border-color var(--dur-fast), background-color var(--dur-fast);
        }
        .tk-chat-item:hover { border-color: var(--line-strong); background: var(--surface-2); }
        .tk-chat-item__top { display: flex; justify-content: space-between; align-items: center; gap: var(--sp-2); }
        .tk-chat-item__type { font-size: var(--fs-sm); font-weight: 700; }
        .tk-chat-item__msg { margin: 0; font-size: var(--fs-sm); color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .tk-chat-item__date { font-size: var(--fs-xs); color: var(--text-muted); }
      `}</style>

      <div className="tk-chips" role="group" aria-label="Mostrar conversaciones" style={{ marginBottom: 'var(--sp-4)' }}>
        <button type="button" onClick={() => setFilter('OPEN')} className="tk-chip" aria-pressed={filter === 'OPEN'}>
          Sin resolver
        </button>
        <button type="button" onClick={() => setFilter('ALL')} className="tk-chip" aria-pressed={filter === 'ALL'}>
          Todas
        </button>
      </div>

      {filteredChats.length === 0 ? (
        <div className="tk-empty">
          <h2>{filter === 'OPEN' ? 'No tienes conversaciones sin resolver' : 'Aún no tienes conversaciones'}</h2>
          <p>
            Cuando le escribas a un organizador o pidas un reembolso desde un boleto, la conversación aparecerá aquí.
          </p>
        </div>
      ) : (
        <ul className="tk-chats">
          {filteredChats.map((chat) => {
            const lastMessage = chat.history_chat[chat.history_chat.length - 1]
            const label = chat.status === 'OPEN' ? 'Sin resolver' : chat.status === 'RESOLVED' ? 'Resuelta' : 'Cerrada'
            return (
              <li key={chat.uuid}>
                <button type="button" className="tk-chat-item" onClick={() => setActiveChatUuid(chat.uuid)}>
                  <span className="tk-chat-item__top">
                    <span className="tk-chat-item__type">{targetTypeLabel(chat.target_type)}</span>
                    <span className={`tk-badge ${chat.status === 'OPEN' ? 'tk-badge--warn' : ''}`}>{label}</span>
                  </span>
                  <p className="tk-chat-item__msg">{lastMessage?.message || 'Sin mensajes todavía'}</p>
                  <span className="tk-chat-item__date">
                    {new Date(chat.updated_at).toLocaleString('es-MX', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {activeChatUuid && (
        <VendorChatModal
          isOpen={!!activeChatUuid}
          onClose={() => {
            setActiveChatUuid(null)
            loadChats()
          }}
          chatUuid={activeChatUuid}
        />
      )}
    </>
  )
}
