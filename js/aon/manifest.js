// Vignette list for the "Camera always on" side stage (v3.2). One file name per entry, without ".js", all in js/aon/.
// Order = rotation order. A name whose file is missing or broken is skipped with one console warning (never an error).
// The integrator adds dance, nard, extra_* here after the worker modules are merged and removes the two placeholders.
// Test override: ?aonmods=dance,nard
// v3.2 integration: the six worker vignettes (dance E, nard F, extra_a-d G); placeholders removed from the rotation
export const VIGNETTES = ['dance', 'nard', 'extra_a', 'extra_b', 'extra_c', 'extra_d'];
