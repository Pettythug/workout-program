const KNOWN_MODIFIER_TOKENS = new Set([
    'barbell',
    'db',
    'dumbbell',
    'band',
    'cable',
    'single',
    'alt',
    'overhand',
    'underhand',
    'neutral',
    'wide',
    'narrow'
]);

const REP_RANGES = ['r1_3', 'r4_7', 'r8_12', 'r13_plus'];

export const INITIAL_VARIATION_OPTIONS = {
    barbell: false,
    dumbbell: false,
    band: false,
    cable: false,
    single: false,
    alt: false,
    overhand: false,
    underhand: false,
    neutral: false,
    wide: false,
    narrow: false
};

function parseVariationName(name) {
    let base = String(name || '').trim();
    const tokens = [];

    while (base) {
        const match = base.match(/\s*\(([^()]+)\)\s*$/);
        if (!match) break;

        const groupTokens = match[1]
            .split(',')
            .map(token => token.trim())
            .filter(Boolean);

        if (groupTokens.length > 0 && groupTokens.every(t => KNOWN_MODIFIER_TOKENS.has(t.toLowerCase()))) {
            tokens.unshift(...groupTokens.map(t => t.toLowerCase()));
            base = base.slice(0, match.index).trim();
        } else {
            break;
        }
    }

    return { baseName: base, tokens };
}

export function extractBaseName(name) {
    return parseVariationName(name).baseName;
}

export function extractEquipmentTag(name) {
    const { tokens } = parseVariationName(name);
    if (tokens.includes('barbell')) return 'Barbell';
    if (tokens.includes('db') || tokens.includes('dumbbell')) return 'DB';
    if (tokens.includes('band')) return 'Band';
    if (tokens.includes('cable')) return 'Cable';
    return null;
}

function formatVariation(baseName, modifiers) {
    const cleanModifiers = modifiers.filter(Boolean);
    if (cleanModifiers.length === 0) return baseName;
    return `${baseName} (${cleanModifiers.join(', ')})`;
}

export function buildVariationNames(baseName, options = {}) {
    const cleanBase = String(baseName || '').trim();
    if (!cleanBase) return [];

    const {
        standard = false,
        barbell = false,
        dumbbell = false,
        band = false,
        cable = false,
        single = false,
        alt = false,
        overhand = false,
        underhand = false,
        neutral = false,
        wide = false,
        narrow = false
    } = options;

    const results = [];
    const seen = new Set();

    const addName = (modifiers = []) => {
        const formatted = formatVariation(cleanBase, modifiers).trim();
        const key = formatted.toLowerCase();
        if (formatted && !seen.has(key)) {
            seen.add(key);
            results.push(formatted);
        }
    };

    const executions = [];
    if (single) executions.push('Single');
    if (alt) executions.push('Alt');

    const widths = [];
    if (wide) widths.push('Wide');
    if (narrow) widths.push('Narrow');

    const grips = [];
    if (overhand) grips.push('Overhand');
    if (underhand) grips.push('Underhand');
    if (neutral) grips.push('Neutral');

    let gripCombos = [];
    if (widths.length > 0 && grips.length > 0) {
        widths.forEach(w => {
            grips.forEach(g => {
                gripCombos.push([w, g]);
            });
        });
    } else if (widths.length > 0) {
        gripCombos = widths.map(w => [w]);
    } else if (grips.length > 0) {
        gripCombos = grips.map(g => [g]);
    }

    const hasAnyEquipment = Boolean(barbell || dumbbell || band || cable);
    const hasGripCombos = gripCombos.length > 0;

    // 1. No equipment checked (or explicit standard fallback)
    if (!hasAnyEquipment || standard) {
        if (hasGripCombos) {
            gripCombos.forEach(combo => addName([...combo]));
            executions.forEach(exec => {
                gripCombos.forEach(combo => addName([exec, ...combo]));
            });
        } else {
            addName([]);
            executions.forEach(exec => addName([exec]));
        }
    }

    // 2. Barbell never auto-combines with Single or Alt
    if (barbell) {
        if (hasGripCombos) {
            gripCombos.forEach(combo => addName(['Barbell', ...combo]));
        } else {
            addName(['Barbell']);
        }
    }

    // 3. Dumbbell (DB), Band, and/or Cable
    const equipmentList = [];
    if (dumbbell) equipmentList.push('DB');
    if (band) equipmentList.push('Band');
    if (cable) equipmentList.push('Cable');

    equipmentList.forEach(eq => {
        if (hasGripCombos) {
            gripCombos.forEach(combo => addName([eq, ...combo]));
            executions.forEach(exec => {
                gripCombos.forEach(combo => addName([eq, exec, ...combo]));
            });
        } else {
            addName([eq]);
            executions.forEach(exec => addName([eq, exec]));
        }
    });

    return results;
}

export function isBandTaggedEntry(entry) {
    if (!entry) return false;
    return entry.usedBand === true || /\[band\]/i.test(String(entry.note || ''));
}

export function isDedicatedBandExercise(exerciseName) {
    return /\bband(s)?\b/i.test(String(exerciseName || ''));
}

export function calculateBestForExercise(exercise) {
    if (!exercise || !exercise.history) return {};
    const dedicatedBand = isDedicatedBandExercise(exercise.name);
    const byPerson = {};

    (exercise.history || []).forEach(entry => {
        if (!entry) return;
        if (!dedicatedBand && isBandTaggedEntry(entry)) return;

        const reps = parseInt(String(entry.reps || '').replace(/[^0-9]/g, ''), 10) || 0;
        if (reps <= 0) return; // Strictly exclude entries with reps <= 0 or duration <= 0

        const person = (entry.person || '').toLowerCase().trim();
        if (!person) return;

        let range = entry.range;
        if (range === '1-3' || range === '1_3') range = 'r1_3';
        else if (range === '4-7' || range === '4_7') range = 'r4_7';
        else if (range === '8-12' || range === '8_12') range = 'r8_12';
        else if (range === '13+' || range === '13_plus' || range === '13') range = 'r13_plus';
        if (!REP_RANGES.includes(range)) return;

        if (!byPerson[person]) {
            byPerson[person] = { r1_3: null, r4_7: null, r8_12: null, r13_plus: null };
        }

        const current = byPerson[person][range];
        const newW = parseFloat(String(entry.weight || '').replace(/[^0-9.-]/g, '')) || 0;
        const curW = current ? (parseFloat(String(current.weight || '').replace(/[^0-9.-]/g, '')) || 0) : 0;
        const curR = current ? (parseInt(String(current.reps || '').replace(/[^0-9]/g, ''), 10) || 0) : 0;

        if (!current || newW > curW || (newW === curW && reps > curR)) {
            byPerson[person][range] = { reps: entry.reps, weight: entry.weight };
        }
    });

    return byPerson;
}

const EXPLICIT_REP_RANGE_MAP = {
    r1_3: '1-3',
    '1-3': '1-3',
    '1_3': '1-3',
    r4_7: '4-7',
    '4-7': '4-7',
    '4_7': '4-7',
    r8_12: '8-12',
    '8-12': '8-12',
    '8_12': '8-12',
    r13_plus: '13+',
    '13+': '13+',
    '13_plus': '13+',
    '13': '13+',
    r15_20: '13+'
};

/**
 * Formats a personal best record for display in target lock and exercise cards.
 * Timed exercises show weight only when positive numeric weight is present.
 */
export function formatBestValue(bestEntry, isTimed) {
    if (!bestEntry) return '';
    if (isTimed) {
        const weightStr = String(bestEntry.weight ?? '').trim();
        const weightNum = parseFloat(weightStr.replace(/[^0-9.]/g, '')) || 0;
        return weightNum > 0 ? `${bestEntry.reps}s x ${weightStr}` : `${bestEntry.reps}s`;
    }
    return `${bestEntry.reps}x${bestEntry.weight}`;
}

/**
 * Matches a history entry against a UI rep-range filter pill.
 * Entries with an explicit range match strictly by range so timed holds
 * logged on lower-rep days are not pulled into 13+ by duration >= 13.
 */
export function matchesRepRange(entry, filter) {
    if (!filter || filter === 'ALL') return true;
    const rStr = String(entry?.range || '').trim().toLowerCase();
    const explicitFilter = EXPLICIT_REP_RANGE_MAP[rStr];
    if (explicitFilter) {
        return explicitFilter === filter;
    }

    const reps = parseInt(String(entry?.reps ?? '').replace(/[^0-9]/g, ''), 10);
    const hasValidReps = !isNaN(reps) && String(entry?.reps ?? '').trim() !== '';
    if (!hasValidReps) return false;

    if (filter === '1-3') return reps >= 1 && reps <= 3;
    if (filter === '4-7') return reps >= 4 && reps <= 7;
    if (filter === '8-12') return reps >= 8 && reps <= 12;
    if (filter === '13+') return reps >= 13;
    return false;
}
