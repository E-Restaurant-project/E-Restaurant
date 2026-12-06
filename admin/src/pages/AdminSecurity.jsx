import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  ShieldBan,
  RefreshCw,
  Search,
  Trash2,
  Ban,
  Unlock,
  Clock,
  Activity,
  LogIn,
  LogOut,
  Users
} from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage';
import { useToast } from '../hooks/useToast';
import { apiService } from '../services/api';
import { Button } from '../components/common/Button';

const EVENT_LABELS = {
  ADMIN_LOGIN_FAILED: { km: 'លួចចូល Admin ខុសពាក្យសម្ងាត់', en: 'Failed Admin Login' },
  ADMIN_2FA_FAILED: { km: 'វាយកូដ 2FA Admin ខុស', en: 'Failed Admin 2FA' },
  UNAUTHORIZED_ADMIN_ACCESS: { km: 'ព្យាយាមចូល Admin API ខុសសិទ្ធិ', en: 'Unauthorized Admin Access' },
  PAYMENT_FRAUD_ATTEMPT: { km: 'បន្លំការបង់ប្រាក់ / Replay Attack', en: 'Payment Fraud / Replay' },
  NOSQL_INJECTION_BLOCKED: { km: 'វាយប្រហារ NoSQL Injection', en: 'NoSQL Injection Blocked' },
  RATE_LIMIT_EXCEEDED: { km: 'បាញ់ Spam លើសកំណត់', en: 'Rate Limit Exceeded' },
  IP_AUTO_BLOCKED: { km: 'ប្លុក IP ស្វ័យប្រវត្តិ (៣០នាទី)', en: 'IP Auto-Blocked (30m)' },
  IP_MANUAL_BLOCKED: { km: 'ប្លុក IP ដោយ Admin', en: 'IP Manually Blocked' },
  SUSPICIOUS_MULTI_DEVICE_LOGIN: { km: 'សង្ស័យ៖ ចូលគណនី Admin ពីច្រើនទីតាំង/ឧបករណ៍', en: 'Suspicious Multi-Location Admin Login' },
  ADMIN_SESSION_REVOKED: { km: 'ផ្តាច់ឧបករណ៍ចាស់ (1 Device/Account)', en: 'Previous Device Signed Out (1-Device Rule)' },
  ADMIN_LOGIN_SUCCESS: { km: 'Admin ចូលប្រព័ន្ធ (Login)', en: 'Admin Signed In' },
  ADMIN_LOGOUT: { km: 'Admin ចាកចេញ (Logout)', en: 'Admin Signed Out' }
};

const SEVERITY_STYLES = {
  CRITICAL: { bg: '#fee2e2', color: '#b91c1c', border: '#fecaca' },
  HIGH: { bg: '#ffedd5', color: '#c2410c', border: '#fed7aa' },
  MEDIUM: { bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
  LOW: { bg: '#f1f5f9', color: '#475569', border: '#e2e8f0' }
};

export const AdminSecurity = () => {
  const { language } = useLanguage();
  const { showToast } = useToast();
  const isKm = language === 'km';

  const [activeTab, setActiveTab] = useState('logs'); // 'logs' | 'activity' | 'blocked'
  const [logs, setLogs] = useState([]);
  const [adminSummary, setAdminSummary] = useState([]);
  const [adminHistory, setAdminHistory] = useState([]);
  const [blockedIps, setBlockedIps] = useState([]);
  const [stats, setStats] = useState({ total24h: 0, critical24h: 0, failedAdmin24h: 0, blockedCount: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('all');

  // Manual Block IP form
  const [manualIp, setManualIp] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [manualDuration, setManualDuration] = useState('30'); // '30' | '1440' | 'permanent'

  const fetchSecurityData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [logsRes, blockedRes, activityRes] = await Promise.all([
        apiService.getSecurityLogs({ severity: severityFilter, search }),
        apiService.getBlockedIps(),
        apiService.getAdminActivity()
      ]);
      if (logsRes?.success) {
        setLogs(Array.isArray(logsRes.data) ? logsRes.data : []);
        if (logsRes.stats) setStats(logsRes.stats);
      }
      if (blockedRes?.success) {
        setBlockedIps(Array.isArray(blockedRes.data) ? blockedRes.data : []);
      }
      if (activityRes?.success && activityRes.data) {
        setAdminSummary(Array.isArray(activityRes.data.summary) ? activityRes.data.summary : []);
        setAdminHistory(Array.isArray(activityRes.data.history) ? activityRes.data.history : []);
      }
    } catch (_) {
      // Ignore transient errors
    } finally {
      if (!silent) setLoading(false);
    }
  }, [severityFilter, search]);

  useEffect(() => {
    fetchSecurityData();
    const timer = setInterval(() => fetchSecurityData(true), 15000);
    return () => clearInterval(timer);
  }, [fetchSecurityData]);

  const handleQuickBlockIp = async (ip, reason = 'Suspicious activity detected', durationMinutes = 30) => {
    const res = await apiService.blockIp({ ip, reason, durationMinutes });
    if (res?.success) {
      showToast(
        isKm ? `បានប្លុក IP ${ip} ជោគជ័យ` : `Blocked IP ${ip} successfully`,
        'success'
      );
      fetchSecurityData(true);
    } else {
      showToast(res?.error || (isKm ? 'មិនអាចប្លុក IP បានទេ' : 'Failed to block IP'), 'error');
    }
  };

  const handleManualBlockSubmit = async (e) => {
    e.preventDefault();
    if (!manualIp.trim()) return;
    const durationMinutes = manualDuration === 'permanent' ? null : Number(manualDuration);
    await handleQuickBlockIp(
      manualIp.trim(),
      manualReason.trim() || 'Manually blocked by Admin',
      durationMinutes
    );
    setManualIp('');
    setManualReason('');
  };

  const handleUnblockIp = async (ip) => {
    const res = await apiService.unblockIp(ip);
    if (res?.success) {
      showToast(isKm ? `បានដោះប្លុក IP ${ip} រួចរាល់` : `Unblocked IP ${ip}`, 'info');
      fetchSecurityData(true);
    } else {
      showToast(res?.error || 'Failed to unblock IP', 'error');
    }
  };

  const handleClearLogs = async () => {
    if (!window.confirm(isKm ? 'តើអ្នកចង់លុបកំណត់ត្រាសុវត្ថិភាពទាំងអស់មែនទេ?' : 'Clear all security logs?')) {
      return;
    }
    const res = await apiService.clearSecurityLogs();
    if (res?.success) {
      showToast(isKm ? 'បានសម្អាតកំណត់ត្រាសុវត្ថិភាពទាំងអស់' : 'Security logs cleared', 'info');
      fetchSecurityData(true);
    }
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString(isKm ? 'km-KH' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const blockedSet = new Set(blockedIps.map((b) => b.ip));

  return (
    <div>
      {/* Topbar */}
      <div className="admin-topbar">
        <h1 className="admin-topbar__title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ShieldAlert size={24} color="var(--color-primary)" />
          <span>{isKm ? 'ប្រព័ន្ធការពារ & តាមដានអ្នកវាយប្រហារ' : 'Security & Intrusion Monitor'}</span>
        </h1>
        <div style={{ display: 'flex', gap: '8px' }}>
          <Button variant="outline" size="sm" onClick={() => fetchSecurityData()} icon={<RefreshCw size={15} />}>
            {isKm ? 'ធ្វើបច្ចុប្បន្នភាព' : 'Refresh'}
          </Button>
          {logs.length > 0 && activeTab === 'logs' && (
            <Button variant="ghost" size="sm" onClick={handleClearLogs} style={{ color: '#dc2626' }} icon={<Trash2 size={15} />}>
              {isKm ? 'សម្អាត' : 'Clear'}
            </Button>
          )}
        </div>
      </div>

      <div className="admin-content">
        {/* KPI Summary Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 'var(--space-md)',
            marginBottom: 'var(--space-lg)'
          }}
        >
          <div className="admin-card" style={{ padding: '16px 18px' }}>
            <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>
              {isKm ? 'ការប៉ុនប៉ងវាយប្រហារ (២៤ម៉ោង)' : 'Alerts (24h)'}
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
              {stats.total24h}
            </div>
          </div>

          <div className="admin-card" style={{ padding: '16px 18px' }}>
            <div style={{ fontSize: '0.8rem', color: '#b91c1c', fontWeight: 600 }}>
              {isKm ? 'ការវាយប្រហារធ្ងន់ធ្ងរ (Critical)' : 'Critical Threats (24h)'}
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#dc2626', marginTop: '4px' }}>
              {stats.critical24h}
            </div>
          </div>

          <div className="admin-card" style={{ padding: '16px 18px' }}>
            <div style={{ fontSize: '0.8rem', color: '#c2410c', fontWeight: 600 }}>
              {isKm ? 'លួចចូល Admin ខុស (២៤ម៉ោង)' : 'Failed Admin Logins (24h)'}
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#ea580c', marginTop: '4px' }}>
              {stats.failedAdmin24h}
            </div>
          </div>

          <div className="admin-card" style={{ padding: '16px 18px' }}>
            <div style={{ fontSize: '0.8rem', color: '#8b1538', fontWeight: 600 }}>
              {isKm ? 'IP កំពុងត្រូវបានប្លុក' : 'Active Blocked IPs'}
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#8b1538', marginTop: '4px' }}>
              {stats.blockedCount}
            </div>
          </div>
        </div>

        {/* Modern 3-Tab Segmented Pill Switch */}
        <div style={{ marginBottom: 'var(--space-lg)' }}>
          <div
            role="tablist"
            style={{
              position: 'relative',
              display: 'inline-grid',
              gridTemplateColumns: '1fr 1fr 1fr',
              padding: '5px',
              backgroundColor: '#f1ece4',
              borderRadius: '14px',
              border: '1px solid rgba(139, 21, 56, 0.12)',
              boxShadow: 'inset 0 2px 5px rgba(0, 0, 0, 0.05)',
              minWidth: 'min(100%, 600px)'
            }}
          >
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: '5px',
                bottom: '5px',
                left: '5px',
                width: 'calc(33.333% - 3.33px)',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #8b1538 0%, #b91c1c 100%)',
                boxShadow: '0 4px 12px rgba(139, 21, 56, 0.28)',
                transform:
                  activeTab === 'logs'
                    ? 'translateX(0%)'
                    : activeTab === 'activity'
                      ? 'translateX(100%)'
                      : 'translateX(200%)',
                transition: 'transform 0.28s cubic-bezier(0.34, 1.25, 0.64, 1)',
                pointerEvents: 'none',
                zIndex: 0
              }}
            />

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'logs'}
              onClick={() => setActiveTab('logs')}
              style={{
                position: 'relative',
                zIndex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '10px 14px',
                border: 'none',
                backgroundColor: 'transparent',
                color: activeTab === 'logs' ? '#ffffff' : '#64748b',
                fontWeight: 700,
                fontSize: '0.86rem',
                borderRadius: '10px',
                cursor: 'pointer',
                transition: 'color 0.2s ease',
                whiteSpace: 'nowrap'
              }}
            >
              <Activity size={15} />
              <span>{isKm ? 'ការវាយប្រហារ' : 'Alerts'}</span>
              <span
                style={{
                  backgroundColor: activeTab === 'logs' ? 'rgba(255,255,255,0.22)' : '#fee2e2',
                  color: activeTab === 'logs' ? '#ffffff' : '#dc2626',
                  fontSize: '0.7rem',
                  padding: '2px 7px',
                  borderRadius: '9999px',
                  fontWeight: 800
                }}
              >
                {logs.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'activity'}
              onClick={() => setActiveTab('activity')}
              style={{
                position: 'relative',
                zIndex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '10px 14px',
                border: 'none',
                backgroundColor: 'transparent',
                color: activeTab === 'activity' ? '#ffffff' : '#64748b',
                fontWeight: 700,
                fontSize: '0.86rem',
                borderRadius: '10px',
                cursor: 'pointer',
                transition: 'color 0.2s ease',
                whiteSpace: 'nowrap'
              }}
            >
              <Users size={15} />
              <span>{isKm ? 'ចេញ-ចូល Admin' : 'Admin Logins'}</span>
              <span
                style={{
                  backgroundColor: activeTab === 'activity' ? 'rgba(255,255,255,0.22)' : '#e0f2fe',
                  color: activeTab === 'activity' ? '#ffffff' : '#0284c7',
                  fontSize: '0.7rem',
                  padding: '2px 7px',
                  borderRadius: '9999px',
                  fontWeight: 800
                }}
              >
                {adminSummary.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'blocked'}
              onClick={() => setActiveTab('blocked')}
              style={{
                position: 'relative',
                zIndex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '10px 14px',
                border: 'none',
                backgroundColor: 'transparent',
                color: activeTab === 'blocked' ? '#ffffff' : '#64748b',
                fontWeight: 700,
                fontSize: '0.86rem',
                borderRadius: '10px',
                cursor: 'pointer',
                transition: 'color 0.2s ease',
                whiteSpace: 'nowrap'
              }}
            >
              <ShieldBan size={15} />
              <span>{isKm ? 'IP បានប្លុក' : 'Blocked IPs'}</span>
              <span
                style={{
                  backgroundColor: activeTab === 'blocked' ? 'rgba(255,255,255,0.22)' : '#e2e8f0',
                  color: activeTab === 'blocked' ? '#ffffff' : '#475569',
                  fontSize: '0.7rem',
                  padding: '2px 7px',
                  borderRadius: '9999px',
                  fontWeight: 800
                }}
              >
                {blockedIps.length}
              </span>
            </button>
          </div>
        </div>

        {/* TAB 1: ATTACK LOGS */}
        {activeTab === 'logs' && (
          <div className="admin-card">
            <div className="admin-card__header" style={{ flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {['all', 'CRITICAL', 'HIGH', 'MEDIUM'].map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setSeverityFilter(sev)}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '8px',
                      border: '1px solid',
                      borderColor: severityFilter === sev ? '#8b1538' : '#e2e8f0',
                      backgroundColor: severityFilter === sev ? '#8b1538' : '#ffffff',
                      color: severityFilter === sev ? '#ffffff' : '#475569',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {sev === 'all' ? (isKm ? 'ទាំងអស់' : 'All') : sev}
                  </button>
                ))}
              </div>

              <div style={{ position: 'relative', minWidth: '220px' }}>
                <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  className="form-input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isKm ? 'ស្វែងរក IP ឬ Email...' : 'Search IP or Email...'}
                  style={{ paddingLeft: '34px', height: '38px', fontSize: '0.84rem' }}
                />
              </div>
            </div>

            <div className="admin-table-container">
              {loading ? (
                <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                  {isKm ? 'កំពុងទាញទិន្នន័យ...' : 'Loading security logs...'}
                </div>
              ) : logs.length === 0 ? (
                <div style={{ padding: '48px 20px', textAlign: 'center', color: '#15803d' }}>
                  <ShieldCheck size={40} style={{ margin: '0 auto 10px', display: 'block' }} />
                  <div style={{ fontWeight: 700, fontSize: '1rem' }}>
                    {isKm ? 'ប្រព័ន្ធមានសុវត្ថិភាពល្អ — មិនទាន់មានការវាយប្រហារឡើយ' : 'All clear — No intrusion attempts detected'}
                  </div>
                </div>
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{isKm ? 'ម៉ោង' : 'Time'}</th>
                      <th>{isKm ? 'កម្រិត' : 'Severity'}</th>
                      <th>{isKm ? 'ប្រភេទវាយប្រហារ' : 'Event Type'}</th>
                      <th>IP Address</th>
                      <th>{isKm ? 'ព័ត៌មានលម្អិត' : 'Details'}</th>
                      <th>{isKm ? 'សកម្មភាព' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => {
                      const sevStyle = SEVERITY_STYLES[log.severity] || SEVERITY_STYLES.LOW;
                      const label = EVENT_LABELS[log.type]?.[isKm ? 'km' : 'en'] || log.type;
                      const isAlreadyBlocked = blockedSet.has(log.ip);

                      return (
                        <tr key={log._id}>
                          <td style={{ fontSize: '0.78rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Clock size={12} /> {formatTime(log.createdAt)}
                            </span>
                          </td>
                          <td>
                            <span
                              style={{
                                fontSize: '0.7rem',
                                fontWeight: 800,
                                padding: '2px 8px',
                                borderRadius: '9999px',
                                backgroundColor: sevStyle.bg,
                                color: sevStyle.color,
                                border: `1px solid ${sevStyle.border}`
                              }}
                            >
                              {log.severity}
                            </span>
                          </td>
                          <td style={{ fontWeight: 700, fontSize: '0.84rem', color: '#1e293b' }}>
                            {label}
                            {log.targetEmail && (
                              <div style={{ fontSize: '0.75rem', color: '#8b1538', fontWeight: 600 }}>
                                {log.targetEmail}
                              </div>
                            )}
                          </td>
                          <td style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.84rem', color: '#0f172a' }}>
                            {log.ip}
                          </td>
                          <td style={{ fontSize: '0.8rem', color: '#475569', maxWidth: '280px' }}>
                            <div>{log.details}</div>
                            {log.path && (
                              <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontFamily: 'monospace' }}>
                                {log.method} {log.path}
                              </div>
                            )}
                          </td>
                          <td>
                            {isAlreadyBlocked ? (
                              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#dc2626' }}>
                                {isKm ? 'បានប្លុករួច' : 'Blocked'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleQuickBlockIp(log.ip, `Blocked from alert: ${log.type}`, 30)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '4px 10px',
                                  borderRadius: '6px',
                                  border: '1px solid #fecaca',
                                  backgroundColor: '#fff5f5',
                                  color: '#dc2626',
                                  fontSize: '0.76rem',
                                  fontWeight: 700,
                                  cursor: 'pointer'
                                }}
                              >
                                <Ban size={12} />
                                <span>{isKm ? 'ប្លុក ៣០នាទី' : 'Block 30m'}</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: ADMIN LOGIN / LOGOUT ACTIVITY */}
        {activeTab === 'activity' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
            {/* Per-Admin Login/Logout Count Summary */}
            <div className="admin-card">
              <div className="admin-card__header">
                <h3 style={{ fontSize: '1.05rem', color: 'var(--color-primary-dark)', margin: 0 }}>
                  {isKm ? 'សង្ខេបចំនួនដងចេញ-ចូលរបស់ Admin (៣០ ថ្ងៃចុងក្រោយ)' : 'Admin Login / Logout Summary (Last 30 Days)'}
                </h3>
              </div>
              <div className="admin-table-container">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Admin</th>
                      <th>{isKm ? 'ស្ថានភាព' : 'Status'}</th>
                      <th>{isKm ? 'ចំនួនដងចូល (Login)' : 'Logins'}</th>
                      <th>{isKm ? 'ចំនួនដងចេញ (Logout)' : 'Logouts'}</th>
                      <th>{isKm ? 'IP ចុងក្រោយ' : 'Last IP'}</th>
                      <th>{isKm ? 'ចូលចុងក្រោយ' : 'Last Login'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {adminSummary.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>{a.name}</div>
                          <div style={{ fontSize: '0.76rem', color: '#64748b' }}>{a.email}</div>
                        </td>
                        <td>
                          {a.isLocked ? (
                            <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 8px', borderRadius: '9999px', backgroundColor: '#fee2e2', color: '#b91c1c' }}>
                              {isKm ? 'ជាប់សោរសុវត្ថិភាព' : 'Locked'}
                            </span>
                          ) : a.isOnline ? (
                            <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 8px', borderRadius: '9999px', backgroundColor: '#dcfce7', color: '#15803d' }}>
                              {isKm ? 'កំពុងប្រើ (Online)' : 'Online'}
                            </span>
                          ) : (
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '2px 8px', borderRadius: '9999px', backgroundColor: '#f1f5f9', color: '#64748b' }}>
                              {isKm ? 'ចាកចេញ (Offline)' : 'Offline'}
                            </span>
                          )}
                        </td>
                        <td>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 800, color: '#15803d' }}>
                            <LogIn size={14} /> {a.loginCount} {isKm ? 'ដង' : ''}
                          </span>
                        </td>
                        <td>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 800, color: '#475569' }}>
                            <LogOut size={14} /> {a.logoutCount} {isKm ? 'ដង' : ''}
                          </span>
                        </td>
                        <td style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.82rem' }}>{a.lastLoginIp}</td>
                        <td style={{ fontSize: '0.8rem', color: '#64748b' }}>{formatTime(a.lastLoginAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Chronological Login / Logout History */}
            <div className="admin-card">
              <div className="admin-card__header">
                <h3 style={{ fontSize: '1.05rem', color: 'var(--color-primary-dark)', margin: 0 }}>
                  {isKm ? 'ប្រវត្តិចេញ-ចូលលម្អិត' : 'Detailed Session History'}
                </h3>
              </div>
              <div className="admin-table-container">
                {adminHistory.length === 0 ? (
                  <div style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
                    {isKm ? 'មិនទាន់មានប្រវត្តិចេញ-ចូលនៅឡើយទេ' : 'No login/logout history yet'}
                  </div>
                ) : (
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>{isKm ? 'ម៉ោង' : 'Time'}</th>
                        <th>{isKm ? 'សកម្មភាព' : 'Action'}</th>
                        <th>Admin Email</th>
                        <th>IP Address</th>
                        <th>{isKm ? 'ព័ត៌មានឧបករណ៍' : 'Details'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {adminHistory.map((h) => (
                        <tr key={h._id}>
                          <td style={{ fontSize: '0.78rem', color: '#64748b', whiteSpace: 'nowrap' }}>{formatTime(h.createdAt)}</td>
                          <td>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                padding: '2px 8px',
                                borderRadius: '9999px',
                                backgroundColor:
                                  h.type === 'ADMIN_LOGIN_SUCCESS'
                                    ? '#dcfce7'
                                    : h.type === 'ADMIN_LOGOUT'
                                      ? '#f1f5f9'
                                      : '#fef3c7',
                                color:
                                  h.type === 'ADMIN_LOGIN_SUCCESS'
                                    ? '#15803d'
                                    : h.type === 'ADMIN_LOGOUT'
                                      ? '#475569'
                                      : '#b45309'
                              }}
                            >
                              {EVENT_LABELS[h.type]?.[isKm ? 'km' : 'en'] || h.type}
                            </span>
                          </td>
                          <td style={{ fontWeight: 600, fontSize: '0.82rem', color: '#8b1538' }}>{h.targetEmail || '-'}</td>
                          <td style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.82rem' }}>{h.ip}</td>
                          <td style={{ fontSize: '0.78rem', color: '#475569' }}>{h.details}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: BLOCKED IPS */}
        {activeTab === 'blocked' && (
          <div className="admin-card">
            <div className="admin-card__header" style={{ flexWrap: 'wrap', gap: '12px' }}>
              <h3 style={{ fontSize: '1.05rem', color: 'var(--color-primary-dark)', margin: 0 }}>
                {isKm ? 'បញ្ជី IP ដែលកំពុងប្លុក' : 'Active Blocked IPs'}
              </h3>

              <form onSubmit={handleManualBlockSubmit} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  type="text"
                  className="form-input"
                  value={manualIp}
                  onChange={(e) => setManualIp(e.target.value)}
                  placeholder="IP (e.g. 203.0.113.5)"
                  style={{ width: '170px', height: '36px', fontSize: '0.82rem' }}
                  required
                />
                <input
                  type="text"
                  className="form-input"
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  placeholder={isKm ? 'មូលហេតុ...' : 'Reason...'}
                  style={{ width: '170px', height: '36px', fontSize: '0.82rem' }}
                />
                <select
                  className="form-input"
                  value={manualDuration}
                  onChange={(e) => setManualDuration(e.target.value)}
                  style={{ width: '125px', height: '36px', fontSize: '0.82rem' }}
                >
                  <option value="30">{isKm ? '៣០ នាទី' : '30 mins'}</option>
                  <option value="1440">{isKm ? '២៤ ម៉ោង' : '24 hours'}</option>
                  <option value="permanent">{isKm ? 'អចិន្ត្រៃយ៍' : 'Permanent'}</option>
                </select>
                <Button variant="primary" size="sm" type="submit" icon={<Ban size={14} />}>
                  {isKm ? 'ប្លុក IP' : 'Block IP'}
                </Button>
              </form>
            </div>

            <div className="admin-table-container">
              {blockedIps.length === 0 ? (
                <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                  {isKm ? 'មិនមាន IP ណាមួយកំពុងត្រូវបានប្លុកឡើយ' : 'No IP addresses are currently blocked'}
                </div>
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>IP Address</th>
                      <th>{isKm ? 'ប្រភេទ' : 'Type'}</th>
                      <th>{isKm ? 'មូលហេតុ' : 'Reason'}</th>
                      <th>{isKm ? 'ផុតកំណត់' : 'Expires'}</th>
                      <th>{isKm ? 'សកម្មភាព' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {blockedIps.map((item) => (
                      <tr key={item._id || item.ip}>
                        <td style={{ fontFamily: 'monospace', fontWeight: 800, color: '#0f172a' }}>{item.ip}</td>
                        <td>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: '9999px',
                              backgroundColor: item.isAuto ? '#fef3c7' : '#fee2e2',
                              color: item.isAuto ? '#b45309' : '#b91c1c'
                            }}
                          >
                            {item.isAuto ? (isKm ? 'ស្វ័យប្រវត្តិ (Auto)' : 'Auto-Shield') : (item.blockedBy || 'Admin')}
                          </span>
                        </td>
                        <td style={{ fontSize: '0.82rem', color: '#475569' }}>{item.reason}</td>
                        <td style={{ fontSize: '0.8rem', color: '#64748b' }}>
                          {item.expiresAt ? formatTime(item.expiresAt) : (isKm ? 'អចិន្ត្រៃយ៍' : 'Permanent')}
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => handleUnblockIp(item.ip)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '4px 10px',
                              borderRadius: '6px',
                              border: '1px solid #bbf7d0',
                              backgroundColor: '#f0fdf4',
                              color: '#15803d',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            <Unlock size={12} />
                            <span>{isKm ? 'ដោះប្លុក' : 'Unblock'}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
