import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'حدث خطأ غير متوقع أثناء تشغيل البوابة.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('permission') || parsed.error.includes('insufficient')) {
          readable = 'تعذر إتمام العملية بسبب صلاحيات الحساب. يرجى التأكد من تسجيل الدخول الصحيح والمحاولة مرة أخرى.';
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      if (error?.message) {
        readable = error.message;
      }
    }
    const lower = readable.toLowerCase();
    if (lower.includes('firebaseapp.com') || lower.includes('total-research')) {
      readable = 'تعذر إتمام العملية حالياً، يرجى إعادة تحميل البوابة والمحاولة مرة أخرى.';
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        dir="rtl"
        className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-6"
      >
        <div className="max-w-md w-full rounded-2xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-6 text-center space-y-4 shadow-lg">
          <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-extrabold">تعذر عرض الصفحة</h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[44px] px-5 rounded-xl bg-[#0F4C81] text-white text-sm font-bold hover:bg-[#0c3e6a] inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>إعادة تحميل البوابة</span>
          </button>
        </div>
      </div>
    );
  }
}
