import { Clock, LogOut, RefreshCw } from 'lucide-react';
import type { UserDto } from '../types';

interface PendingApprovalViewProps {
  user: UserDto;
  onRefresh: () => void;
  onLogout: () => void;
}

export function PendingApprovalView({ user, onRefresh, onLogout }: PendingApprovalViewProps) {
  const isRejected = user.approvalStatus === 'REJECTED';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F7F9] px-4 py-12">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-8">
        <div className="flex items-center gap-3 text-slate-500">
          <Clock className="h-5 w-5 text-amber-600" />
          <span className="text-sm font-medium text-slate-600">Account verification</span>
        </div>

        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900">
          {isRejected ? 'Access declined' : 'Waiting for approval'}
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          {isRejected
            ? `Your account (${user.email}) was not approved for employee portal access. Contact your HR administrator if you believe this is a mistake.`
            : `Welcome, ${user.fullName}. Your account (${user.email}) has been created as an Employee and is awaiting administrator review. Once an Admin approves your account and links your employee record, your profile and payslips will appear here.`}
        </p>

        <div className="mt-6 border-t border-slate-100 pt-5 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Role: Employee</span>
            <span aria-hidden="true">·</span>
            <span>Status: {isRejected ? 'Rejected' : 'Pending approval'}</span>
            <span aria-hidden="true">·</span>
            <span>Sign-in: {user.authProvider === 'GOOGLE' ? 'Google' : 'Email'}</span>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {!isRejected && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap"
            >
              <RefreshCw className="h-4 w-4" />
              Check status
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
