import { useEffect, useState, useCallback } from 'react';

// ==================== 属性配置 ====================

const ATTR_CONFIG: Record<string, { label: string; icon: string; color: string }> = {
  strength: { label: '力量', icon: '💪', color: '#ff4d4f' },
  charm: { label: '魅力', icon: '🫦', color: '#eb2f96' },
  vitality: { label: '活力', icon: '❤️', color: '#fa541c' },
  knowledge: { label: '知识', icon: '🧠', color: '#1890ff' },
  endurance: { label: '耐力', icon: '🏃', color: '#52c41a' },
  wisdom: { label: '智慧', icon: '✨', color: '#722ed1' },
};

interface RewardDataSet {
  strength: number;
  charm: number;
  vitality: number;
  knowledge: number;
  endurance: number;
  wisdom: number;
  total_points: number;
}

interface Props {
  visible: boolean;
  taskTitle: string;
  rewards: RewardDataSet | null;
  onComplete: () => void;
}

// ==================== 五彩纸屑粒子 ====================

interface Particle {
  id: number;
  color: string;
  size: number;
  rotation: number;
  dx: number;    // 水平偏移量 (px)
  dy: number;    // 垂直偏移量 (px)
  rotationSpeed: number;
  delay: number;
}

function generateParticles(count: number): Particle[] {
  const colors = ['#ff4d4f', '#faad14', '#52c41a', '#1890ff', '#eb2f96', '#722ed1', '#13c2c2', '#fa8c16'];
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    color: colors[Math.floor(Math.random() * colors.length)],
    size: 6 + Math.random() * 8,
    rotation: Math.random() * 360,
    // 从中心向上/向四周爆发
    dx: (Math.random() - 0.5) * 220,
    dy: -(40 + Math.random() * 180),
    rotationSpeed: (Math.random() - 0.5) * 720,
    delay: Math.random() * 0.15,
  }));
}

// ==================== 进度条组件 ====================

function AnimatedBar({ value, maxVal, color, icon, label }: {
  value: number; maxVal: number; color: string; icon: string; label: string;
}) {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setWidth(100), 100);
    return () => clearTimeout(timer);
  }, []);

  const pct = maxVal > 0 ? (value / maxVal) * 100 : 0;

  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
        <span style={{ fontSize: 12, fontWeight: 500, color: '#555' }}>
          {icon} {label}
        </span>
        <span style={{ fontSize: 12, fontWeight: 700, color }}>+{value}</span>
      </div>
      <div style={{
        height: 8,
        background: '#f0f0f0',
        borderRadius: 4,
        overflow: 'hidden',
      }}>
        <div style={{
          height: '100%',
          width: `${width}%`,
          maxWidth: `${pct}%`,
          background: `linear-gradient(90deg, ${color}88, ${color})`,
          borderRadius: 4,
          transition: 'width 0.8s cubic-bezier(0.34, 1.56, 0.64, 1)',
        }} />
      </div>
    </div>
  );
}

// ==================== 主组件 ====================

export default function CelebrationOverlay({ visible, taskTitle, rewards, onComplete }: Props) {
  const [particles, setParticles] = useState<Particle[]>([]);
  const [show, setShow] = useState(false);
  const [exiting, setExiting] = useState(false);

  const startExit = useCallback(() => {
    setExiting(true);
    setTimeout(() => {
      setShow(false);
      setExiting(false);
      onComplete();
    }, 400);
  }, [onComplete]);

  useEffect(() => {
    if (visible && rewards) {
      setShow(true);
      setExiting(false);
      setParticles(generateParticles(40));

      // 自动关闭
      const timer = setTimeout(startExit, 3500);
      return () => clearTimeout(timer);
    }
  }, [visible, rewards, startExit]);

  if (!show) return null;

  const maxVal = Math.max(
    ...Object.keys(ATTR_CONFIG).map(k => (rewards as any)?.[k] || 0),
    1
  );

  const nonZeroAttrs = Object.entries(ATTR_CONFIG)
    .filter(([key]) => (rewards as any)?.[key] > 0);

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 9999,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      pointerEvents: exiting ? 'none' : 'auto',
    }}>
      {/* 遮罩 */}
      <div style={{
        position: 'absolute',
        inset: 0,
        background: 'rgba(0,0,0,0.35)',
        animation: exiting
          ? 'celebrationFadeOut 0.4s ease forwards'
          : 'celebrationFadeIn 0.3s ease',
      }} />

      {/* 主卡片（相对定位，作为纸屑粒子的锚点） */}
      <div style={{
        position: 'relative',
        background: '#fff',
        borderRadius: 16,
        padding: '28px 32px 24px',
        minWidth: 280,
        maxWidth: 360,
        boxShadow: '0 12px 48px rgba(0,0,0,0.15)',
        animation: exiting
          ? 'celebrationScaleOut 0.4s ease forwards'
          : 'celebrationScaleIn 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
        textAlign: 'center',
        overflow: 'visible',
      }}>
        {/* 五彩纸屑 — 从卡片顶部居中爆发 */}
        <div style={{
          position: 'absolute',
          top: 0,
          left: '50%',
          pointerEvents: 'none',
          overflow: 'visible',
        }}>
          {particles.map(p => {
            const fallDy = p.dy + 300; // 最终落下位置
            return (
              <div
                key={p.id}
                style={{
                  position: 'absolute',
                  width: p.size,
                  height: p.size * 0.6,
                  background: p.color,
                  borderRadius: 2,
                  opacity: exiting ? 0 : 1,
                  animation: exiting
                    ? 'none'
                    : `confettiBurst 1.2s ease-out ${p.delay}s forwards, confettiFade 0.4s ease 2.6s forwards`,
                  '--dx': `${p.dx}px`,
                  '--dy': `${p.dy}px`,
                  '--fall-y': `${fallDy}px`,
                  '--rot': `${p.rotationSpeed}deg`,
                  transformOrigin: 'center center',
                } as React.CSSProperties}
              />
            );
          })}
        </div>

        {/* 标题 */}
        <div style={{ fontSize: 36, marginBottom: 4 }}>🎉</div>
        <div style={{ fontSize: 16, fontWeight: 700, color: '#333', marginBottom: 4 }}>
          任务完成！
        </div>
        <div style={{ fontSize: 12, color: '#999', marginBottom: 20, lineHeight: '1.4' }}>
          {taskTitle}
        </div>

        {/* 总分 */}
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          background: '#fff7e6',
          border: '1px solid #ffd591',
          borderRadius: 20,
          padding: '4px 16px',
          marginBottom: 20,
          fontSize: 18,
          fontWeight: 700,
          color: '#fa8c16',
        }}>
          ⭐ +{rewards?.total_points || 0}
        </div>

        {/* 属性进度条 */}
        <div style={{ textAlign: 'left' }}>
          {nonZeroAttrs.length > 0 ? (
            nonZeroAttrs.map(([key, cfg]) => (
              <AnimatedBar
                key={key}
                value={(rewards as any)[key]}
                maxVal={maxVal}
                color={cfg.color}
                icon={cfg.icon}
                label={cfg.label}
              />
            ))
          ) : (
            <div style={{ fontSize: 12, color: '#999' }}>未获得属性奖励</div>
          )}
        </div>
      </div>

      {/* 动画关键帧 */}
      <style>{`
        @keyframes celebrationFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes celebrationFadeOut {
          from { opacity: 1; }
          to { opacity: 0; }
        }
        @keyframes celebrationScaleIn {
          from { transform: scale(0.5); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
        @keyframes celebrationScaleOut {
          from { transform: scale(1); opacity: 1; }
          to { transform: scale(0.8); opacity: 0; }
        }
        @keyframes confettiBurst {
          0% {
            transform: translate(0, 0) rotate(0deg);
            opacity: 1;
          }
          60% {
            opacity: 1;
          }
          100% {
            transform: translate(var(--dx), var(--dy)) rotate(var(--rot));
            opacity: 0.7;
          }
        }
        @keyframes confettiFade {
          from { opacity: 0.7; }
          to { opacity: 0; }
        }
      `}</style>
    </div>
  );
}
