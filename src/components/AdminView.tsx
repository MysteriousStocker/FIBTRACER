import React, { useEffect, useState } from 'react';
import { Trash2, ArrowLeft } from 'lucide-react';
import { safeFetchJson } from '../utils/api';

interface AdminUserRow {
  id: number;
  username: string;
  email: string;
  password_hash: string;
}

interface AdminViewProps {
  token: string;
  onBack: () => void;
}

export const AdminView: React.FC<AdminViewProps> = ({ token, onBack }) => {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await safeFetchJson<{ users?: AdminUserRow[] }>('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUsers(data.users || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, [token]);

  const handleDelete = async (id: number) => {
    try {
      await safeFetchJson(`/api/admin/users/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      setUsers((prev) => prev.filter((u) => u.id !== id));
    } catch (err: any) {
      setError(err.message || 'Failed to delete user.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-stone-900">Admin Console</h2>
          <p className="text-sm text-stone-600">Manage registered FibTracer user accounts</p>
        </div>
        <button
          onClick={onBack}
          className="px-4 py-2 rounded-lg border border-[#D6C7B2] bg-[#FBF8F3] hover:bg-[#EFE6D8] text-stone-800 text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Analyzer</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="bg-[#FBF8F3] border border-[#E2D7C5] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2D7C5] text-xs text-stone-600 bg-[#EFE6D8]/70">
                <th className="py-3 px-4 font-medium">ID</th>
                <th className="py-3 px-4 font-medium">Username</th>
                <th className="py-3 px-4 font-medium">Email Address</th>
                <th className="py-3 px-4 font-medium">Password Hash</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2D7C5]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-stone-500">
                    Loading user directory...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-stone-500">
                    No registered accounts found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#EFE6D8]/40 transition-colors">
                    <td className="py-3 px-4 font-mono-num text-stone-700">{u.id}</td>
                    <td className="py-3 px-4 text-stone-900 font-medium">{u.username}</td>
                    <td className="py-3 px-4 text-stone-700">{u.email}</td>
                    <td
                      className="py-3 px-4 font-mono-num text-xs text-stone-500 max-w-[200px] truncate"
                      title={u.password_hash}
                    >
                      {u.password_hash}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {u.email !== 'anandsagaidavid@gmail.com' ? (
                        <button
                          onClick={() => handleDelete(u.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-medium transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      ) : (
                        <span className="text-xs text-amber-700 font-medium">Owner</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
