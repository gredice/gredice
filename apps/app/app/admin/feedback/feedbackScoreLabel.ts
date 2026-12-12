export function feedbackScoreLabel(score: string | null) {
    if (!score) return 'Bez ocjene';
    if (score === '-1') return 'Negativna (−1)';
    if (score === '0') return 'Neutralna (0)';
    if (score === '1') return 'Pozitivna (1)';
    return `Ocjena ${score}`;
}
