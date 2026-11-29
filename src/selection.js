// Keep the reviewed local revision across a remote-head retry. A newly arrived
// file never joins the selection just because the original action was Select all.
export function reviewSelection(show) {
    let approved;
    return async plan => {
        const files = plan.canSend ? [...plan.outgoing, ...plan.conflicts] : [];
        if (!approved || files.some(file => approved.has(file.path) && approved.get(file.path) !== file.here)) {
            const choice = await show({...plan, selection: true, outgoing: files, conflicts: []});
            if (!choice) return null;
            approved = new Map(files.filter(file => choice.selected.has(file.path)).map(file => [file.path, file.here]));
        }
        const selected = new Set(files.filter(file => approved.has(file.path)).map(file => file.path));
        const conflicts = new Map(), overlaps = [];
        for (const change of plan.conflicts) {
            if (plan.merges.get(change.path)?.overlaps === 0) {
                conflicts.set(change.path, {kind: "merge", send: selected.has(change.path)});
            } else overlaps.push(change);
        }
        if (overlaps.length) {
            const choice = await show({...plan, selection: false, requireResolution: true, allowedUploads: selected,
                incoming: [], outgoing: [], conflicts: overlaps});
            if (!choice) return null;
            for (const {path} of overlaps) {
                let value = choice.conflicts.get(path);
                if (!value || value === "later") return null;
                if (!selected.has(path)) {
                    if (value === "local") value = "keep-local";
                    if (value.send) value = {...value, send: false};
                }
                conflicts.set(path, value);
            }
        }
        return {selected, conflicts};
    };
}
