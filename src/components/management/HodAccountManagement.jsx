import { useEffect, useState } from 'react';
import { ManagementApi } from '../../services/api';

export default function HodAccountManagement() {
  const [accounts, setAccounts] = useState(null);
  const [accountId, setAccountId] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    ManagementApi.listHodAccounts()
      .then(items => { if (active) setAccounts(items); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, []);

  async function resetPassword(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await ManagementApi.resetHodPassword(accountId, password);
      setPassword('');
      setSuccess('Password reset. The HOD must sign in again.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 text-slate-900">
      <h2 className="text-lg font-semibold">HOD Accounts</h2>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {success && <p role="status" className="mt-3 text-sm text-emerald-700">{success}</p>}
      {!accounts && !error && <p className="mt-3 text-sm">Loading HOD accounts…</p>}
      {accounts?.length === 0 && <p className="mt-3 text-sm">No HOD accounts found.</p>}
      {accounts?.length > 0 && (
        <form onSubmit={resetPassword} className="mt-4 max-w-lg space-y-4">
          <label className="block text-sm font-medium">
            HOD login ID
            <select
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2"
              value={accountId}
              onChange={event => {
                setAccountId(event.target.value);
                setPassword('');
                setSuccess('');
                setError('');
              }}
              required
              disabled={busy}
            >
              <option value="">Select an HOD</option>
              {accounts.map(account => (
                <option key={account.id} value={account.id}>{account.name} ({account.email})</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            New password
            <input
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              value={password}
              onChange={event => setPassword(event.target.value)}
              required
              disabled={busy}
            />
          </label>
          <button
            type="submit"
            disabled={busy || !accountId}
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Resetting…' : 'Reset password'}
          </button>
        </form>
      )}
    </section>
  );
}
