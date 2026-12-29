export const subjectIcons = Object.freeze([
    'atom','flask-conical','calculator','dna','book-open','globe','landmark','languages','music',
    'palette','code','brain','microscope','graduation-cap','pencil','compass','briefcase','heart','star','folder',
]);

// Keep the saved color intact. Lighten dark accents for small labels and icons
// on the dark workspace, including tinted calendar blocks.
export function subjectTint(color) {
    if (!/^#[a-f0-9]{6}$/i.test(color)) return '#b7a3ff';
    const rgb = color.slice(1).match(/../g).map(value => parseInt(value, 16));
    const linear = n => n <= 10 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4;
    const luminance = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    for (let mix = 0; mix <= 100; mix += 5) {
        const tint = rgb.map(c => Math.round(c + (255 - c) * mix / 100));
        const background = tint.map((c, i) => c * 0.21 + [21, 21, 34][i] * 0.79);
        if ((luminance(tint) + 0.05) / (luminance(background) + 0.05) >= 4.5) {
            return '#' + tint.map(c => c.toString(16).padStart(2, '0')).join('');
        }
    }
    return '#ffffff';
}

export function indexSubjects(rows) {
    const all = rows.map(row => ({ ...row, tint: subjectTint(row.color) }))
        .sort((a, b) => a.sort_order - b.sort_order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return {
        all, active: all.filter(s => !s.archived_at), archived: all.filter(s => s.archived_at),
        byId: Object.fromEntries(all.map(s => [s.id, s])),
    };
}
