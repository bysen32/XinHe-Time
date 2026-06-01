import { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import MobileLayout from './MobileLayout';
import AppLayout from './AppLayout';

// ==================== 响应式布局断点 ====================
const MOBILE_BREAKPOINT = 768; // px

/**
 * 根据窗口宽度自动切换布局：
 * - < 768px → MobileLayout (底部Tab栏)
 * - >= 768px → AppLayout (侧边栏)
 * 
 * 只在断点切换时重新渲染，不随每次 resize 刷新
 */
export default function ResponsiveLayout() {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < MOBILE_BREAKPOINT;
    }
    return true; // SSR fallback
  });

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const handleResize = () => {
      // 防抖：resize 结束后 150ms 再判断
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
      }, 150);
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, []);

  if (isMobile) {
    return <MobileLayout />;
  }

  return <AppLayout />;
}
