import { useAppContext } from '../context/AppContext';

/**
 * Session-level Start Workout action button and active session indicator banner.
 * Rendered above the Active Exercise bar in tracker views so the session timer
 * can be started or reset without scrolling into the Warm-Up card.
 */
export default function StartWorkoutBanner({ onStart }) {
    const { sessionStartTime, startSession, endSession } = useAppContext();

    if (!sessionStartTime) {
        return (
            <button
                type="button"
                className="btn-accent"
                onClick={() => {
                    if (startSession) startSession();
                    if (onStart) onStart();
                }}
                style={{
                    width: '100%',
                    minWidth: 0,
                    boxSizing: 'border-box',
                    background: 'var(--accent)',
                    color: '#000',
                    fontWeight: 'bold',
                    padding: '12px 10px',
                    borderRadius: '8px',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: 13,
                    letterSpacing: 1,
                    marginBottom: 14,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    whiteSpace: 'normal',
                    gap: 6
                }}
            >
                ▶ START WORKOUT
            </button>
        );
    }

    return (
        <div
            style={{
                marginBottom: 14,
                padding: '8px 12px',
                background: 'rgba(249, 115, 22, 0.09)',
                border: '1px solid rgba(249, 115, 22, 0.35)',
                borderRadius: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                width: '100%',
                boxSizing: 'border-box',
                fontSize: 12
            }}
        >
            <span style={{ color: 'var(--accent)', fontWeight: 'bold', minWidth: 0 }}>
                ⏱ Workout Started
            </span>
            <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                    if (endSession) endSession();
                }}
                style={{
                    padding: '4px 8px',
                    fontSize: 10,
                    border: '1px solid var(--border)',
                    color: 'var(--muted)',
                    cursor: 'pointer',
                    flexShrink: 0,
                    boxSizing: 'border-box'
                }}
            >
                Reset
            </button>
        </div>
    );
}
