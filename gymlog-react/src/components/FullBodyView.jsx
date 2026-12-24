import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useAppContext, resolveAccessoryItem } from '../context/AppContext';
import { matchesLocation } from '../utils/locationHelper';
import ExerciseCard from './ExerciseCard';
import WarmUpCard from './WarmUpCard';
import StartWorkoutBanner from './StartWorkoutBanner';
import AccessoryBlock from './AccessoryBlock';
import SettingsModal from './SettingsModal';
import HelpDrawer from './HelpDrawer';
import SessionStatsModal from './SessionStatsModal';
import GuestUpgradeModal from './GuestUpgradeModal';
import TimerWidget from './TimerWidget';

export default function FullBodyView() {
    const { 
        exercises, fullBodyWorkoutDay, updateFullBodyWorkoutDay, loading, fullBodySwaps, swapFullBodyExercise,
        locations, activeLocation, updateActiveLocation, exerciseStatus, 
        resetExerciseStatus, clearAllExerciseStatus,
        sessionStartTime, resetSessionTime, completeWorkoutSession, undoWorkoutSession, deviceOwner,
        timerMode, setTimerMode, timerIsRunning, startRestTimer,
        warmUpStatus, selectedWarmUp, resetWarmUp, getDefaultRestForRepRange, isSyncing
    } = useAppContext();

    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [isStatsOpen, setIsStatsOpen] = useState(false);
    const [isHelpOpen, setIsHelpOpen] = useState(false);
    const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
    const [view, setView] = useState('tracker'); // 'tracker' | 'full-list'
    const [viewingWarmUp, setViewingWarmUp] = useState(false);
    const [selectedExerciseIndex, setSelectedExerciseIndex] = useState(null);
    const [isWorkoutComplete, setIsWorkoutComplete] = useState(() => {
        return localStorage.getItem('gymlog_fullBody_complete') === 'true';
    });
    const [completedSummary, setCompletedSummary] = useState(() => {
        try {
            const cached = localStorage.getItem('gymlog_fullBody_last_summary');
            return cached ? JSON.parse(cached) : null;
        } catch {
            return null;
        }
    });

    const [accessoriesList, setAccessoriesList] = useState(() => {
        try {
            const saved = localStorage.getItem('gymlog_fullBody_session_accessories');
            return saved ? JSON.parse(saved) : [];
        } catch {
            return [];
        }
    });

    useEffect(() => {
        localStorage.setItem('gymlog_fullBody_session_accessories', JSON.stringify(accessoriesList));
    }, [accessoriesList]);

    const getRepRange = (day) => {
        const position = ((day - 1) % 16);
        if (position < 4) return '8-12';
        if (position < 8) return '1-3';
        if (position < 12) return '13+';
        return '4-7';
    };

    useEffect(() => {
        if (!timerIsRunning) {
            setTimerMode(getDefaultRestForRepRange(getRepRange(fullBodyWorkoutDay)));
        }
    }, [fullBodyWorkoutDay]);

    const groupedExercises = useMemo(() => {
        if (!exercises || exercises.length === 0) return {};

        const grouped = {};
        exercises.forEach(ex => {
            if (!ex || !ex.name) return;
            grouped[ex.name.toLowerCase()] = {
                baseName: ex.name,
                category: ex.category,
                variations: { Standard: ex },
                ex
            };
        });

        return grouped;
    }, [exercises]);

    const plannedExercises = useMemo(() => {
        if (!groupedExercises || Object.keys(groupedExercises).length === 0) return [];

        const availableGroups = Object.values(groupedExercises);
        const daySwaps = (fullBodySwaps && fullBodySwaps[fullBodyWorkoutDay]) || {};

        const pick = (categories) => {
            let subset = availableGroups.filter(g => {
                const ex = g.variations["Standard"] || Object.values(g.variations)[0];
                return categories.includes(g.category) && matchesLocation(ex.location, activeLocation);
            });
            if (subset.length === 0) {
                subset = availableGroups.filter(g => {
                    const ex = g.variations["Standard"] || Object.values(g.variations)[0];
                    return categories.includes(g.category) && matchesLocation(ex.location, "Anywhere");
                });
            }
            if (subset.length === 0) {
                subset = availableGroups.filter(g => {
                    return categories.includes(g.category);
                });
            }
            if (subset.length === 0) return null;
            
            // Deterministic calculation: derive rotation directly from fullBodyWorkoutDay
            const isAlternatingCategory = categories.includes('Plank Core') || categories.includes('Rotational Core');
            const dayCycleIndex = isAlternatingCategory 
                ? Math.max(0, Math.floor((fullBodyWorkoutDay - 1) / 2))
                : Math.max(0, fullBodyWorkoutDay - 1);
            const originalPick = subset[dayCycleIndex % subset.length];
            const originalBaseKey = originalPick.baseName.toLowerCase();
            
            let finalPick = originalPick;
            if (daySwaps[originalBaseKey]) {
                const swappedName = daySwaps[originalBaseKey];
                const foundEx = exercises.find(e => e.name.toLowerCase() === swappedName.toLowerCase());
                if (foundEx) {
                    finalPick = {
                        baseName: foundEx.name,
                        category: foundEx.category,
                        variations: { "Standard": foundEx },
                        ex: foundEx
                    };
                } else if (groupedExercises[swappedName.toLowerCase()]) {
                    finalPick = groupedExercises[swappedName.toLowerCase()];
                } else {
                    finalPick = {
                        baseName: swappedName,
                        category: originalPick.category,
                        variations: {
                            "Standard": { name: swappedName, category: originalPick.category, history: [] }
                        },
                        ex: { name: swappedName, category: originalPick.category, history: [] }
                    };
                }
            }

            return {
                ...finalPick,
                originalBaseKey,
                alternatives: subset.filter(g => g.baseName.toLowerCase() !== finalPick.baseName.toLowerCase())
            };
        };

        const activeCoreCategory = fullBodyWorkoutDay % 2 !== 0 ? 'Plank Core' : 'Rotational Core';

        const pickedGroups = [
            pick(['Explosive']),
            pick(['Knee Dominant']),
            pick(['Hip Dominant']),
            pick(['Vertical Push']),
            pick(['Horizontal Push']),
            pick(['Vertical Pull']),
            pick(['Horizontal Pull']),
            pick([activeCoreCategory])
        ];

        return pickedGroups.filter(Boolean);
    }, [groupedExercises, fullBodyWorkoutDay, fullBodySwaps, activeLocation]);

    const resolvedAccessories = useMemo(() => {
        if (!accessoriesList || !groupedExercises) return [];
        return accessoriesList
            .map(item => resolveAccessoryItem(item, exercises, groupedExercises))
            .filter(Boolean);
    }, [exercises, groupedExercises, accessoriesList]);

    useEffect(() => {
        if (!exercises || exercises.length === 0 || !accessoriesList || accessoriesList.length === 0) return;
        const valid = accessoriesList.filter(
            item => resolveAccessoryItem(item, exercises, groupedExercises) !== null
        );
        if (valid.length !== accessoriesList.length) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setAccessoriesList(valid);
        }
    }, [exercises, groupedExercises, accessoriesList]);

    const handleLogSetSaved = () => {
        startRestTimer(parseInt(timerMode, 10));
    };

    const isGroupCompleteOrSkipped = useCallback((group) => {
        if (!group) return true;
        const vars = Object.values(group.variations || {});
        return vars.some(v => exerciseStatus[v.name] === 'done' || exerciseStatus[v.name] === 'skipped');
    }, [exerciseStatus]);

    useEffect(() => {
        if (selectedExerciseIndex === null) return;
        const isOutOfBounds = selectedExerciseIndex < 0 || selectedExerciseIndex >= plannedExercises.length;
        if (isOutOfBounds || isGroupCompleteOrSkipped(plannedExercises[selectedExerciseIndex])) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setSelectedExerciseIndex(null);
        }
    }, [selectedExerciseIndex, plannedExercises, isGroupCompleteOrSkipped]);

    const prevDoneCountRef = React.useRef(0);

    // Effect to recycle skipped exercises back to active if all are done/skipped OR a new exercise is done
    React.useEffect(() => {
        if (!plannedExercises || plannedExercises.length === 0) return;
        
        let allDoneOrSkipped = true;
        let hasSkipped = false;
        let skippedVariations = [];
        let currentDoneCount = 0;
        
        plannedExercises.forEach(group => {
            const vars = Object.values(group.variations || {});
            const doneOrSkipped = vars.some(v => exerciseStatus[v.name] === 'done' || exerciseStatus[v.name] === 'skipped');
            const skipped = vars.some(v => exerciseStatus[v.name] === 'skipped');
            
            vars.forEach(v => {
                if (exerciseStatus[v.name] === 'done') currentDoneCount++;
            });
            
            if (!doneOrSkipped) allDoneOrSkipped = false;
            if (skipped) {
                hasSkipped = true;
                vars.forEach(v => {
                    if (exerciseStatus[v.name] === 'skipped') {
                        skippedVariations.push(v.name);
                    }
                });
            }
        });

        const justFinishedOne = currentDoneCount > prevDoneCountRef.current;
        prevDoneCountRef.current = currentDoneCount;

        if ((allDoneOrSkipped || justFinishedOne) && hasSkipped) {
            // Reset the skipped ones back to active
            skippedVariations.forEach(varName => {
                resetExerciseStatus(varName);
            });
        }
    }, [plannedExercises, exerciseStatus, resetExerciseStatus]);

    const completeWorkout = () => {
        if (isSyncing) return;
        const nextDay = fullBodyWorkoutDay + 1;
        const summary = completeWorkoutSession('fullBody', {
            currentDay: fullBodyWorkoutDay,
            nextDay,
            nextType: 'Full Body',
            exercisesList: plannedExercises
        });
        setCompletedSummary(summary);
        setIsWorkoutComplete(true);
        if (deviceOwner === 'Guest' || !deviceOwner) {
            setIsUpgradeModalOpen(true);
        }
    };

    const startNextWorkout = () => {
        // 1. Increment rotations
        plannedExercises.forEach(ex => {
            if (ex && ex.rotationKey) {
                let currentIdx = parseInt(localStorage.getItem('gymlog_fullBody_rotation_' + ex.rotationKey) || '0', 10);
                if (isNaN(currentIdx) || currentIdx < 0) currentIdx = 0;
                const nextIdx = currentIdx + 1;
                localStorage.setItem('gymlog_fullBody_rotation_' + ex.rotationKey, nextIdx.toString());
                console.log(`[Full Body Rotation Audit] Incremented key: ${ex.rotationKey} | Old: ${currentIdx} | New: ${nextIdx}`);
            }
        });

        // 2. Clear global checkmarks
        clearAllExerciseStatus();

        // 3. Reset completion state & session time (day already advanced during completion)
        setIsWorkoutComplete(false);
        localStorage.setItem('gymlog_fullBody_complete', 'false');
        localStorage.removeItem('gymlog_fullBody_last_summary');
        setCompletedSummary(null);
        resetSessionTime();
        resetWarmUp();
        setSelectedExerciseIndex(null);
        setViewingWarmUp(false);
        setView('tracker');

        // 4. Clean up accessories
        localStorage.removeItem('gymlog_fullBody_session_accessories');
        setAccessoriesList([]);
    };

    const handleUndoCompletion = () => {
        undoWorkoutSession('fullBody', { currentDay: fullBodyWorkoutDay });
        setCompletedSummary(null);
        setIsWorkoutComplete(false);
    };

    const handleStartWorkout = () => {
        setSelectedExerciseIndex(null);
        if (warmUpStatus === 'pending') {
            setViewingWarmUp(true);
        }
        setView('tracker');
    };



    if (loading) {
        return (
            <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div className="loading-dot" style={{ color: 'var(--muted)', fontFamily: 'var(--mono)' }}>Loading...</div>
            </div>
        );
    }

    return (
        <div className="main" style={{ paddingBottom: 100 }}>
            <div className="header" style={{ marginBottom: 16 }}>
                <div>
                    <h1 style={{ fontSize: 20, fontWeight: 700, letterSpacing: 5, color: 'var(--accent)' }}>FULL BODY</h1>
                    <div style={{ fontSize: 10, color: 'var(--muted)', letterSpacing: 2, fontFamily: 'var(--mono)', marginTop: 3 }}>
                        #{fullBodyWorkoutDay} | 8 Core Exercises
                    </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                    <div 
                        style={{ background: 'rgba(249, 115, 22, 0.1)', color: 'var(--accent)', padding: '4px 10px', borderRadius: 20, fontSize: 11, fontFamily: 'var(--mono)', fontWeight: 500, display: 'flex', alignItems: 'center' }}
                    >
                        8-SPLIT
                    </div>
                    <button className="btn-ghost" style={{ padding: '6px 10px', fontSize: 16 }} onClick={() => setIsHelpOpen(true)}>❓</button>
                    <button className="btn-ghost" style={{ padding: '6px 10px', fontSize: 16 }} onClick={() => setIsSettingsOpen(true)}>⚙️</button>
                </div>
            </div>

            {view === 'tracker' && (() => {
                if (isWorkoutComplete) {
                    return (
                        <div style={{ textAlign: 'center', padding: 40, color: 'var(--success)', background: '#111', borderRadius: 12, border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
                            <div style={{ fontSize: 40 }}>🎉</div>
                            <h2 style={{ fontSize: 22, fontWeight: 'bold' }}>Full Body Workout Complete!</h2>
                            <p style={{ color: 'var(--muted)', fontSize: 13 }}>Incredible work finishing all 8 core exercise categories.</p>

                            {completedSummary && (
                                <div style={{
                                    width: '100%',
                                    maxWidth: 320,
                                    background: 'var(--surface)',
                                    border: '1px solid var(--border)',
                                    borderRadius: 10,
                                    padding: '16px',
                                    textAlign: 'left',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 8
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>
                                        <span style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', fontFamily: 'var(--mono)' }}>Total Time</span>
                                        <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--accent)', fontFamily: 'var(--mono)' }}>
                                            {completedSummary.durationMinutes} mins
                                        </span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', fontFamily: 'var(--mono)' }}>Time Span</span>
                                        <span style={{ fontSize: 11, color: 'white', fontFamily: 'var(--mono)' }}>
                                            {completedSummary.startTime} • {completedSummary.endTime}
                                        </span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <span style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', fontFamily: 'var(--mono)' }}>Rep Range</span>
                                        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', fontFamily: 'var(--mono)' }}>
                                            {completedSummary.repRange}
                                        </span>
                                    </div>
                                </div>
                            )}

                            {(deviceOwner === 'Guest' || !deviceOwner) && (
                                <div style={{ width: '100%', maxWidth: 360, margin: '8px 0' }}>
                                    <GuestUpgradeModal isInline={true} />
                                </div>
                            )}

                            <button 
                                className="btn-secondary" 
                                onClick={() => setIsStatsOpen(true)}
                                style={{
                                    padding: '10px 18px',
                                    fontSize: 12,
                                    fontWeight: 700,
                                    fontFamily: 'var(--mono)',
                                    border: '1px solid #38bdf8',
                                    color: '#38bdf8',
                                    background: 'rgba(56, 189, 248, 0.1)',
                                    borderRadius: 8,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    cursor: 'pointer'
                                }}
                            >
                                📊 VIEW TIME STATS & AVERAGES
                            </button>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', maxWidth: '240px' }}>
                                <button className="btn-success" onClick={startNextWorkout} style={{ padding: '12px 24px', fontWeight: 'bold', fontSize: 14, width: '100%' }}>
                                    START NEXT WORKOUT
                                </button>
                                <button className="btn-ghost" onClick={handleUndoCompletion} style={{ padding: '8px 16px', fontSize: 11, fontWeight: 'bold', border: '1px solid var(--border)', color: 'var(--muted)' }}>
                                    UNDO COMPLETION
                                </button>
                            </div>
                        </div>
                    );
                }

                let defaultActiveIdx = 0;
                while (defaultActiveIdx < plannedExercises.length) {
                    const group = plannedExercises[defaultActiveIdx];
                    if (!isGroupCompleteOrSkipped(group)) break;
                    defaultActiveIdx++;
                }

                const hasValidSelection =
                    selectedExerciseIndex !== null &&
                    selectedExerciseIndex >= 0 &&
                    selectedExerciseIndex < plannedExercises.length &&
                    !isGroupCompleteOrSkipped(plannedExercises[selectedExerciseIndex]);
                const activeIdx = hasValidSelection ? selectedExerciseIndex : defaultActiveIdx;
                const showWarmUp = viewingWarmUp || (warmUpStatus === 'pending' && !hasValidSelection);

                if (!showWarmUp && activeIdx >= plannedExercises.length) {
                    return (
                        <>
                            <div style={{ textAlign: 'center', padding: 40, color: 'var(--success)', background: '#111', borderRadius: 12, border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
                                <div style={{ fontSize: 40 }}>✅</div>
                                <h2 style={{ fontSize: 22, fontWeight: 'bold' }}>All 8 Exercises Done!</h2>
                                <p style={{ color: 'var(--muted)', fontSize: 13 }}>Tap below to officially complete the workout.</p>
                                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                                    <button 
                                        className="btn-success" 
                                        onClick={completeWorkout} 
                                        disabled={isSyncing}
                                        style={{ 
                                            padding: '12px 24px', 
                                            fontWeight: 'bold', 
                                            fontSize: 14,
                                            opacity: isSyncing ? 0.6 : 1,
                                            cursor: isSyncing ? 'not-allowed' : 'pointer'
                                        }}
                                    >
                                        {isSyncing ? 'SAVING WORKOUT...' : 'Complete Workout'}
                                    </button>
                                    <button className="btn-ghost btn-no-translate" onClick={() => setView('full-list')} style={{ padding: '12px 24px', fontWeight: 'bold', fontSize: 14, border: '1px solid var(--border)' }}>
                                        📋 VIEW LIST
                                    </button>
                                </div>
                            </div>
                            <AccessoryBlock excludeNames={plannedExercises.map(e => e.baseName)} accessoriesList={resolvedAccessories} setAccessoriesList={setAccessoriesList} onLogSet={handleLogSetSaved} activeDay={fullBodyWorkoutDay} />
                        </>
                    );
                }

                const activeGroup = plannedExercises[activeIdx];
                return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                        <div style={{ paddingBottom: 16 }}>
                            <select 
                                value={activeLocation} 
                                onChange={e => updateActiveLocation(e.target.value)}
                                style={{ width: '100%', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: 8, color: 'var(--muted)', fontSize: 10, fontFamily: 'var(--mono)' }}
                            >
                                <option value="all">ALL LOCATIONS</option>
                                {locations.map(l => <option key={l} value={l}>{l.toUpperCase()}</option>)}
                            </select>
                        </div>

                        <div className="info-bar" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 0 }}>
                            <div className="info-item" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 12, textAlign: 'center' }}>
                                <div className="label" style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', fontFamily: 'var(--mono)' }}>Workout</div>
                                <div className="value" style={{ fontSize: 18, fontWeight: 600, color: 'var(--accent)', fontFamily: 'var(--mono)' }}>{fullBodyWorkoutDay}</div>
                            </div>
                            <div className="info-item" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 12, textAlign: 'center' }}>
                                <div className="label" style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', fontFamily: 'var(--mono)' }}>Reps</div>
                                <div className="value" style={{ fontSize: 18, fontWeight: 600, color: 'var(--accent)', fontFamily: 'var(--mono)' }}>{getRepRange(fullBodyWorkoutDay)}</div>
                            </div>
                            <div className="info-item" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 12, textAlign: 'center' }}>
                                <div className="label" style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', fontFamily: 'var(--mono)' }}>Sets</div>
                                <div className="value" style={{ fontSize: 18, fontWeight: 600, color: 'var(--accent)', fontFamily: 'var(--mono)' }}>3</div>
                            </div>
                        </div>

                        <StartWorkoutBanner onStart={handleStartWorkout} />

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#111', padding: 12, borderRadius: 12, border: '1px solid var(--border)' }}>
                            <div>
                                <div style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase' }}>Active Exercise</div>
                                <div style={{ fontSize: 18, fontWeight: 'bold', color: showWarmUp ? 'var(--accent)' : 'white' }}>
                                    {showWarmUp ? (
                                        <span>WARM-UP <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500 }}>(1 / {plannedExercises.length + 1})</span></span>
                                    ) : (
                                        <span>{activeIdx + 1} / {plannedExercises.length}</span>
                                    )}
                                </div>
                            </div>
                            <div style={{ display: 'flex', gap: 8 }}>
                                <button className="btn-ghost btn-no-translate" style={{ fontSize: 12, border: '1px solid var(--border)' }} onClick={() => setView('full-list')}>
                                    📋 FULL LIST
                                </button>
                            </div>
                        </div>

                        {/* Timer Widget */}
                        <TimerWidget />

                        <div id="exerciseList">
                            {showWarmUp ? (
                                <WarmUpCard onAdvance={() => setViewingWarmUp(false)} />
                            ) : (
                                <ExerciseCard 
                                    key={activeIdx} 
                                    group={activeGroup} 
                                    isOpen={true} 
                                    onLogSet={handleLogSetSaved}
                                    activeDay={fullBodyWorkoutDay}
                                    onSwap={(oldName, newName) => {
                                        if (activeGroup.originalBaseKey) {
                                            swapFullBodyExercise(fullBodyWorkoutDay, activeGroup.originalBaseKey, newName);
                                        }
                                    }}
                                />
                            )}
                        </div>

                        <AccessoryBlock excludeNames={plannedExercises.map(e => e.baseName)} accessoriesList={resolvedAccessories} setAccessoriesList={setAccessoriesList} onLogSet={handleLogSetSaved} activeDay={fullBodyWorkoutDay} />

                        <button 
                            className="complete-btn" 
                            onClick={completeWorkout}
                            disabled={isSyncing}
                            style={{ 
                                width: '100%', 
                                background: 'rgba(249, 115, 22, 0.1)', 
                                color: 'var(--accent)', 
                                border: '2px solid var(--accent)', 
                                borderRadius: 'var(--radius)', 
                                padding: 16, 
                                fontWeight: 700, 
                                cursor: isSyncing ? 'not-allowed' : 'pointer', 
                                opacity: isSyncing ? 0.6 : 1,
                                marginTop: 16, 
                                letterSpacing: 1, 
                                textTransform: 'uppercase' 
                            }}
                        >
                            {isSyncing ? 'SAVING WORKOUT...' : 'Complete Workout'}
                        </button>
                    </div>
                );
            })()}

            {view === 'full-list' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <button className="btn-secondary" onClick={() => setView('tracker')} style={{ padding: 12, fontSize: 14 }}>
                        &larr; BACK TO ACTIVE CARD
                    </button>
                    <div style={{ fontSize: 12, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 1, paddingLeft: 4 }}>Full 8-Exercise Order</div>

                    {/* Pre-Workout Warm-Up Item */}
                    <div 
                        style={{ 
                            padding: 12, 
                            background: 'var(--surface)', 
                            border: '1px solid var(--border)', 
                            borderRadius: 8, 
                            display: 'flex', 
                            justifyContent: 'space-between', 
                            alignItems: 'center', 
                            gap: 8,
                            boxSizing: 'border-box',
                            cursor: 'pointer',
                            opacity: warmUpStatus === 'completed' || warmUpStatus === 'skipped' ? 0.7 : 1 
                        }}
                        onClick={() => {
                            setSelectedExerciseIndex(null);
                            setViewingWarmUp(true);
                            setView('tracker');
                        }}
                    >
                        <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 14, fontWeight: 'bold', color: 'var(--accent)' }}>
                                🔥 Pre-Workout Warm-Up
                            </div>
                            {selectedWarmUp && (
                                <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                                    {selectedWarmUp}
                                </div>
                            )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                            <div style={{ 
                                fontSize: 11, 
                                fontWeight: 'bold', 
                                color: warmUpStatus === 'completed' ? 'var(--success)' : warmUpStatus === 'skipped' ? 'var(--skip)' : 'var(--muted)' 
                            }}>
                                {warmUpStatus === 'completed' ? '✓ DONE' : warmUpStatus === 'skipped' ? 'SKIPPED' : 'PENDING'}
                            </div>
                            {(warmUpStatus === 'completed' || warmUpStatus === 'skipped') && (
                                <button 
                                    className="btn-ghost" 
                                    style={{ padding: '4px 10px', fontSize: 10, border: '1px solid var(--border)', color: 'white' }}
                                    onClick={(e) => { 
                                        e.stopPropagation(); 
                                        resetWarmUp();
                                        const allPending = plannedExercises.every(group => {
                                            const vars = Object.values(group.variations || {});
                                            return vars.every(v => exerciseStatus[v.name] !== 'done' && exerciseStatus[v.name] !== 'skipped');
                                        });
                                        if (allPending) {
                                            resetSessionTime();
                                        }
                                        setSelectedExerciseIndex(null);
                                        setViewingWarmUp(true);
                                        setView('tracker'); 
                                    }}
                                >
                                    UNDO
                                </button>
                            )}
                        </div>
                    </div>

                    {plannedExercises.map((group, idx) => {
                        const ex = group.ex || (group.variations && (group.variations["Standard"] || Object.values(group.variations)[0])) || group;
                        const displayName = ex?.name || group.baseName || ("Exercise " + (idx + 1));
                        const variations = Object.values(group.variations || {});
                        const isDone = variations.some(v => exerciseStatus[v.name] === 'done');
                        const isSkipped = variations.some(v => exerciseStatus[v.name] === 'skipped');
                        const isDoneOrSkipped = isDone || isSkipped;
                        
                        return (
                            <div 
                                key={idx} 
                                style={{ 
                                    padding: 12, 
                                    background: 'var(--surface)', 
                                    border: '1px solid var(--border)', 
                                    borderRadius: 8, 
                                    display: 'flex', 
                                    justifyContent: 'space-between', 
                                    alignItems: 'center', 
                                    gap: 8,
                                    boxSizing: 'border-box',
                                    cursor: 'pointer',
                                    opacity: isDoneOrSkipped ? 0.6 : 1 
                                }}
                                onClick={() => {
                                    if (!isDoneOrSkipped) {
                                        setSelectedExerciseIndex(idx);
                                    }
                                    setViewingWarmUp(false);
                                    setView('tracker');
                                }}
                            >
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ fontSize: 14, fontWeight: 'bold', overflowWrap: 'anywhere' }}>{idx + 1}. {displayName}</div>
                                    <div style={{ fontSize: 10, color: 'var(--accent)', fontFamily: 'var(--mono)', textTransform: 'uppercase' }}>{group.category}</div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                                    {isDoneOrSkipped ? (
                                        <>
                                            <div style={{ fontSize: 11, color: isDone ? 'var(--success)' : 'var(--skip)', fontWeight: 'bold' }}>
                                                {isDone ? 'DONE' : 'SKIPPED'}
                                            </div>
                                            <button 
                                                className="btn-ghost" 
                                                style={{ padding: '4px 10px', fontSize: 10, border: '1px solid var(--border)', color: 'white' }}
                                                onClick={(e) => { 
                                                    e.stopPropagation();
                                                    const namesToReset = variations.length > 0
                                                        ? [...new Set(variations.map(v => v?.name).filter(Boolean))]
                                                        : [displayName];
                                                    namesToReset.forEach(name => resetExerciseStatus(name));
                                                    setSelectedExerciseIndex(idx);
                                                    setViewingWarmUp(false);
                                                    setView('tracker'); 
                                                }}
                                            >
                                                UNDO
                                            </button>
                                        </>
                                    ) : (
                                        <span style={{
                                            border: '1px solid var(--accent)',
                                            color: 'var(--accent)',
                                            background: 'rgba(249, 115, 22, 0.1)',
                                            padding: '2px 8px',
                                            borderRadius: 4,
                                            fontSize: 10,
                                            fontWeight: 700,
                                            fontFamily: 'var(--mono)',
                                            whiteSpace: 'nowrap'
                                        }}>
                                            JUMP &rarr;
                                        </span>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            <SessionStatsModal 
                isOpen={isStatsOpen} 
                onClose={() => setIsStatsOpen(false)} 
            />

            <SettingsModal 
                isOpen={isSettingsOpen} 
                onClose={() => setIsSettingsOpen(false)} 
            />

            <HelpDrawer 
                showHelp={isHelpOpen} 
                setShowHelp={setIsHelpOpen} 
            />

            <GuestUpgradeModal
                isOpen={isUpgradeModalOpen}
                onClose={() => setIsUpgradeModalOpen(false)}
            />
        </div>
    );
}
