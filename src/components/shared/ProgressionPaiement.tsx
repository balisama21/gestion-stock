import React from "react";
export function ProgressionPaiement({ paye, reste }: { paye: number; reste: number }) {
  const somme = Math.max(0, paye) + Math.max(0, reste);
  if (!Number.isFinite(somme) || somme <= 0) return null;
  const pourcentage = Math.round((Math.max(0, paye) / somme) * 100);
  return (
    <div className="mb-4">
      <div className="mb-1 flex justify-between text-xs text-muted-foreground">
        <span>Paiement</span>
        <span>{pourcentage} % réglé</span>
      </div>
      <div
        role="progressbar"
        aria-label="Part réglée"
        aria-valuenow={pourcentage}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${pourcentage}%` }} />
      </div>
    </div>
  );
}
