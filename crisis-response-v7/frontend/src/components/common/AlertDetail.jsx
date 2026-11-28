import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, User, Clock, MapPin, CheckCircle, AlertTriangle, UserPlus, MessageSquare, Phone } from 'lucide-react';
import toast from 'react-hot-toast';
import { alertApi, authApi } from '../../utils/api';
import { useAuthStore } from '../../store';
import { SEVERITY_CONFIG, STATUS_CONFIG, timeAgo, formatDateTime, getAlertIcon, TYPE_LABELS } from '../../utils/helpers';

export default function AlertDetail({ alertId, onClose }) {
  const { user } = useAuthStore();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const [staffList, setStaffList] = useState([]);
  const [showAssign, setShowAssign] = useState(false);

  useEffect(() => {
    if (!alertId) return;
    load();
  }, [alertId]);

  async function load() {
    setLoading(true);
    try {
      const [alertData, usersData] = await Promise.all([
        alertApi.get(alertId),
        authApi.users(),
      ]);
      setData(alertData);
      setStaffList(usersData.users.filter(u => u.role === 'staff'));
    } catch (err) {
      toast.error('Failed to load alert');
    } finally {
      setLoading(false);
    }
  }

  async function handleStatus(status) {
    try {
      await alertApi.updateStatus(alertId, status, `Status changed to ${status} by ${user.name}`);
      toast.success(`Alert marked as ${status}`);
      load();
    } catch { toast.error('Failed to update status'); }
  }

  async function handleAssign(staffUserId, eta) {
    try {
      await alertApi.addResponder(alertId, staffUserId, eta);
      toast.success('Responder assigned');
      setShowAssign(false);
      load();
    } catch (err) { toast.error(err?.error || 'Failed to assign'); }
  }

  async function handleAddNote() {
    if (!note.trim()) return;
    try {
      await alertApi.addUpdate(alertId, { action: 'note', message: note });
      setNote('');
      load();
    } catch { toast.error('Failed to add note'); }
  }

  if (!alertId) return null;

  const alert = data?.alert;
  // Ensure metadata is a proper object (backend sends it as parsed JSON)
  const alertMeta = alert?.metadata && typeof alert.metadata === 'object' ? alert.metadata : {};
  const severity = alert ? SEVERITY_CONFIG[alert.severity] : null;
  const status = alert ? STATUS_CONFIG[alert.status] : null;

  return (
    <AnimatePresence>
      <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        className="fixed right-0 top-0 h-full w-full max-w-xl z-50 flex flex-col shadow-2xl"
        style={{ background: '#111827', borderLeft: '1px solid #1e2d45' }}>

        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-slate-400 animate-pulse">Loading alert...</div>
          </div>
        ) : alert ? (
          <>
            {/* Header */}
            <div className="p-5 border-b border-slate-800 shrink-0"
              style={{ borderLeft: `4px solid ${severity?.color}` }}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{getAlertIcon(alert.type)}</span>
                  <div>
                    <h2 className="font-bold text-white text-lg leading-tight">{alert.title}</h2>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${severity?.cls}`}>{severity?.label}</span>
                      <span className="text-xs" style={{ color: status?.color }}>{status?.icon} {status?.label}</span>
                    </div>
                  </div>
                </div>
                <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-800 text-slate-400">
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Info */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { icon: MapPin, label: 'Location', value: `${alert.location}${alert.zone ? ` · ${alert.zone}` : ''}` },
                  { icon: Clock, label: 'Triggered', value: formatDateTime(alert.created_at) },
                  { icon: User, label: 'Reported By', value: alert.triggered_by_name || (alert.triggered_by_role === 'system' ? '🤖 Auto-detected' : 'Unknown') },
                  { icon: AlertTriangle, label: 'Type', value: TYPE_LABELS[alert.type] || alert.type },
                ].map(({ icon: Icon, label, value }) => (
                  <div key={label} className="rounded-xl p-3" style={{ background: '#1a2235', border: '1px solid #1e2d45' }}>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                      <Icon size={11} /> {label}
                    </div>
                    <div className="text-sm text-white font-medium">{value}</div>
                  </div>
                ))}
              </div>

              {/* Voice-triggered badge */}
              {alertMeta?.voice_triggered && (
                <div className="rounded-xl p-3 flex items-start gap-3"
                  style={{ background: 'rgba(139,92,246,0.08)', border: '1px solid rgba(139,92,246,0.3)' }}>
                  <span className="text-xl shrink-0">🎙️</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-purple-400 mb-1">Voice-Activated Emergency</div>
                    {alertMeta?.voice_transcript && (
                      <p className="text-xs text-slate-300 italic mb-1">
                        "{alert.metadata.voice_transcript.substring(0, 140)}"
                      </p>
                    )}
                    <div className="flex items-center gap-3 flex-wrap">
                      {alertMeta?.voice_language && (
                        <span className="text-xs text-slate-500">Language: <span className="text-slate-300">{alert.metadata.voice_language}</span></span>
                      )}
                      {alertMeta?.ai_confidence && (
                        <span className="text-xs text-slate-500">AI confidence: <span className="text-slate-300">{Math.round(alert.metadata.ai_confidence * 100)}%</span></span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* GPS Location Block */}
              {alert.device_lat && alert.device_lng && (
                <div className="rounded-xl p-4" style={{ background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.25)' }}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                      🛰 Device GPS Location
                    </span>
                    <a href={`https://maps.google.com/?q=${alert.device_lat},${alert.device_lng}`}
                      target="_blank" rel="noreferrer"
                      className="text-xs text-blue-400 hover:text-blue-300 underline">
                      Open in Google Maps →
                    </a>
                  </div>
                  {alert.resolved_address && (
                    <p className="text-xs text-white mb-1">📍 {alert.resolved_address}</p>
                  )}
                  <p className="text-xs text-slate-400 font-mono">
                    Lat {Number(alert.device_lat).toFixed(6)}, Lng {Number(alert.device_lng).toFixed(6)}
                    {alert.device_accuracy ? ` · ±${Math.round(alert.device_accuracy)}m` : ''}
                  </p>
                  <div className="mt-3 rounded-lg overflow-hidden">
                    <iframe
                      title="Alert Location"
                      width="100%" height="140"
                      style={{ border: 0, filter: 'invert(0.85) hue-rotate(180deg)' }}
                      src={`https://www.openstreetmap.org/export/embed.html?bbox=${alert.device_lng - 0.003},${alert.device_lat - 0.002},${alert.device_lng + 0.003},${alert.device_lat + 0.002}&layer=mapnik&marker=${alert.device_lat},${alert.device_lng}`}
                    />
                  </div>
                </div>
              )}

              {/* Description */}
              {alert.description && (
                <div className="rounded-xl p-4" style={{ background: '#1a2235', border: '1px solid #1e2d45' }}>
                  <p className="text-sm text-slate-300 leading-relaxed">{alert.description}</p>
                </div>
              )}

              {/* Actions - staff/dispatcher/admin only */}
              {(user?.role === 'staff' || user?.role === 'dispatcher' || user?.role === 'admin') && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Actions</h3>
                  <div className="flex flex-wrap gap-2">
                    {alert.status === 'active' && (
                      <button onClick={() => handleStatus('acknowledged')}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 transition-all">
                        <CheckCircle size={13} /> Acknowledge
                      </button>
                    )}
                    {(alert.status === 'active' || alert.status === 'acknowledged') && (
                      <button onClick={() => handleStatus('responding')}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20 hover:bg-blue-500/20 transition-all">
                        🚀 Mark Responding
                      </button>
                    )}
                    {alert.status !== 'resolved' && alert.status !== 'false_alarm' && (
                      <>
                        <button onClick={() => handleStatus('resolved')}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 transition-all">
                          ✅ Resolve
                        </button>
                        <button onClick={() => handleStatus('false_alarm')}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-700/50 text-slate-400 border border-slate-700 hover:bg-slate-700 transition-all">
                          False Alarm
                        </button>
                      </>
                    )}
                    {(user?.role === 'dispatcher' || user?.role === 'admin') && (
                      <button onClick={() => setShowAssign(!showAssign)}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20 hover:bg-purple-500/20 transition-all">
                        <UserPlus size={13} /> Assign Staff
                      </button>
                    )}
                  </div>

                  {/* Assign panel */}
                  {showAssign && (
                    <div className="mt-3 rounded-xl p-4 space-y-2" style={{ background: '#1a2235', border: '1px solid #1e2d45' }}>
                      <p className="text-xs text-slate-400 mb-3">Select staff to dispatch:</p>
                      {staffList.map(s => {
                        const alreadyAssigned = data.responders?.some(r => r.user_id === s.id);
                        return (
                          <div key={s.id} className="flex items-center justify-between py-2 border-b border-slate-700/50">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-xs font-bold text-white">
                                {s.name.charAt(0)}
                              </div>
                              <div>
                                <div className="text-sm text-white font-medium">{s.name}</div>
                                {s.phone && <div className="text-xs text-slate-500 flex items-center gap-1"><Phone size={9} />{s.phone}</div>}
                              </div>
                            </div>
                            <button disabled={alreadyAssigned} onClick={() => handleAssign(s.id, 5)}
                              className={`text-xs px-3 py-1 rounded-lg transition-all ${
                                alreadyAssigned
                                  ? 'bg-emerald-500/10 text-emerald-400 cursor-default'
                                  : 'bg-blue-500/20 text-blue-400 hover:bg-blue-500/30'
                              }`}>
                              {alreadyAssigned ? '✓ Assigned' : 'Dispatch'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Responders */}
              {data?.responders?.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Responders</h3>
                  <div className="space-y-2">
                    {data.responders.map(r => (
                      <div key={r.id} className="flex items-center justify-between p-3 rounded-xl" style={{ background: '#1a2235', border: '1px solid #1e2d45' }}>
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-xs font-bold text-white">
                            {r.name?.charAt(0)}
                          </div>
                          <div>
                            <div className="text-sm text-white font-medium">{r.name}</div>
                            <div className="text-xs text-slate-500">ETA: {r.eta_minutes} min</div>
                          </div>
                        </div>
                        <span className="text-xs text-blue-400 bg-blue-500/10 px-2 py-1 rounded-full">{r.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Timeline */}
              {data?.updates?.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Timeline</h3>
                  <div className="space-y-3">
                    {data.updates.map((update, i) => (
                      <div key={update.id} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <div className="w-2 h-2 rounded-full bg-slate-600 mt-1.5 shrink-0" />
                          {i < data.updates.length - 1 && <div className="w-px flex-1 bg-slate-800 mt-1" />}
                        </div>
                        <div className="pb-3">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="text-xs font-medium text-white">{update.user_name || 'System'}</span>
                            <span className="text-xs text-slate-600">{timeAgo(update.created_at)}</span>
                          </div>
                          <p className="text-xs text-slate-400">{update.message}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Note input */}
            {(user?.role !== 'guest') && (
              <div className="p-4 border-t border-slate-800 shrink-0">
                <div className="flex gap-2">
                  <input value={note} onChange={e => setNote(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleAddNote()}
                    className="crisis-input flex-1 text-sm" placeholder="Add a note..." />
                  <button onClick={handleAddNote}
                    className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm transition-all">
                    <MessageSquare size={16} />
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-slate-500">Alert not found</div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
