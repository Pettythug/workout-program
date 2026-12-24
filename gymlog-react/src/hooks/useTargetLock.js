import { useAppContext } from '../context/AppContext';
import { formatBestValue } from '../utils/exerciseVariations';

export function useTargetLock(ex, personKey, overrideDay) {
    const { workoutDay } = useAppContext();

    const effectiveDay = overrideDay ?? workoutDay ?? 1;
    const day = (effectiveDay % 16) === 0 ? 16 : (effectiveDay % 16);
    
    let activeRangeKey = "";
    if (day >= 1 && day <= 4) activeRangeKey = "r8_12";
    else if (day >= 5 && day <= 8) activeRangeKey = "r1_3";
    else if (day >= 9 && day <= 12) activeRangeKey = "r13_plus";
    else if (day >= 13 && day <= 16) activeRangeKey = "r4_7";

    const ranges = [
        { key: "r1_3", label: "1-3" },
        { key: "r4_7", label: "4-7" },
        { key: "r8_12", label: "8-12" },
        { key: "r13_plus", label: "13+" }
    ];

    const targetRanges = ranges.map(r => {
        let bestValue = "-";
        if (ex && ex.best && ex.best[personKey] && ex.best[personKey][r.key]) {
            const b = ex.best[personKey][r.key];
            const repsNum = parseInt(String(b.reps || '').replace(/[^0-9]/g, ''), 10) || 0;
            if (repsNum > 0) {
                bestValue = formatBestValue(b, ex.timed);
            }
        }
        return {
            ...r,
            isActive: r.key === activeRangeKey,
            bestValue
        };
    });

    return { activeRangeKey, targetRanges };
}
