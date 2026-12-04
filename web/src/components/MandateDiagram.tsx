/** Precision schematic of the Leash on-chain mandate flow (Owner · MandateVault · Agent · Payee). */
export function MandateDiagram() {
  return (
    <div
      className="diagram-shell"
      role="img"
      aria-label="Architecture diagram showing Owner funding MandateVault, Agent calling agentPayInvoice with a gas-only session key, autonomous settlement to verified Payees under threshold, escalation back to the Owner above threshold, and on-chain revert on policy violations."
    >
      <div className="diagram-bar">
        <span className="diagram-bar-title">MANDATE SETTLEMENT ARCHITECTURE</span>
        <span className="diagram-bar-meta mono">QDay Aevum · 44005</span>
      </div>

      <svg className="diagram-svg" viewBox="0 0 704 408" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="leash-grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.9" fill="#CBD5E1" opacity="0.6" />
          </pattern>
          <marker id="arr-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#475467" />
          </marker>
          <marker id="arr-emerald" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#047857" />
          </marker>
          <marker id="arr-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#B45309" />
          </marker>
          <marker id="arr-danger" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#B42318" />
          </marker>
        </defs>

        {/* Subtle technical dot grid */}
        <rect x="0" y="0" width="704" height="408" fill="#F8FAFC" />
        <rect x="0" y="0" width="704" height="408" fill="url(#leash-grid)" />

        {/* ===== CONNECTORS ===== */}

        {/* 1. Owner -> MandateVault */}
        <path d="M 108 118 L 108 158 L 234 158" stroke="#475467" strokeWidth="1.5" markerEnd="url(#arr-slate)" />
        <rect x="116" y="146" width="110" height="23" rx="4" fill="#FFFFFF" stroke="#D9DEE5" strokeWidth="1" />
        <text x="171" y="161" textAnchor="middle" fill="#344054" fontSize="10.2" fontFamily="JetBrains Mono Variable, monospace" fontWeight="500">
          deposit · grant
        </text>

        {/* 2. Escalation loop: MandateVault -> Owner (vertical stem cleanly at x=388, zero overlap with pill) */}
        <path
          d="M 388 106 L 388 56 L 204 56"
          stroke="#B45309"
          strokeWidth="1.5"
          strokeDasharray="4 3"
          markerEnd="url(#arr-amber)"
        />
        <rect x="214" y="44" width="160" height="23" rx="4" fill="#FFFAEB" stroke="#FEDF89" strokeWidth="1" />
        <text x="294" y="59" textAnchor="middle" fill="#B54708" fontSize="10.5" fontFamily="Inter Variable, sans-serif" fontWeight="600">
          &gt; threshold · reserve funds
        </text>

        {/* 3. Agent -> MandateVault */}
        <path d="M 108 286 L 108 248 L 234 248" stroke="#475467" strokeWidth="1.5" markerEnd="url(#arr-slate)" />
        <rect x="116" y="236" width="110" height="23" rx="4" fill="#FFFFFF" stroke="#D9DEE5" strokeWidth="1" />
        <text x="171" y="251" textAnchor="middle" fill="#344054" fontSize="10.2" fontFamily="JetBrains Mono Variable, monospace" fontWeight="500">
          agentPay(ref)
        </text>

        {/* 4. MandateVault -> Payee (autonomous settlement) */}
        <path d="M 432 142 L 512 142" stroke="#047857" strokeWidth="1.75" markerEnd="url(#arr-emerald)" />
        <rect x="438" y="115" width="68" height="21" rx="4" fill="#ECFDF3" stroke="#ABEFC6" strokeWidth="1" />
        <text x="472" y="129" textAnchor="middle" fill="#067647" fontSize="10.5" fontFamily="Inter Variable, sans-serif" fontWeight="600">
          Auto-pay
        </text>
        <text x="472" y="158" textAnchor="middle" fill="#067647" fontSize="9.5" fontFamily="JetBrains Mono Variable, monospace">
          tUSD8
        </text>

        {/* 5. MandateVault -> Revert Gate */}
        <path d="M 332 298 L 332 340 L 512 340" stroke="#B42318" strokeWidth="1.5" markerEnd="url(#arr-danger)" />
        <rect x="342" y="328" width="160" height="23" rx="4" fill="#FEF3F2" stroke="#FECDCA" strokeWidth="1" />
        <text x="422" y="343" textAnchor="middle" fill="#B42318" fontSize="10.2" fontFamily="Inter Variable, sans-serif" fontWeight="600">
          Over cap · unlisted · revoked
        </text>

        {/* ===== NODES ===== */}

        {/* NODE 1: OWNER */}
        <g>
          <rect x="16" y="20" width="184" height="98" rx="8" fill="#FFFFFF" stroke="#D9DEE5" strokeWidth="1.2" />
          <circle cx="30" cy="38" r="3.5" fill="#111827" />
          <text x="40" y="41.5" fill="#667085" fontSize="10" fontFamily="JetBrains Mono Variable, monospace" fontWeight="600" letterSpacing="0.04em">
            OWNER
          </text>
          <text x="28" y="63" fill="#0F1419" fontSize="13.5" fontFamily="Inter Variable, sans-serif" fontWeight="600">
            Treasury Wallet
          </text>
          <text x="28" y="82" fill="#475467" fontSize="11" fontFamily="Inter Variable, sans-serif">
            Holds vault custody in tUSD8
          </text>
          <text x="28" y="99" fill="#475467" fontSize="11" fontFamily="Inter Variable, sans-serif">
            Approves escalations · Revokes
          </text>
        </g>

        {/* NODE 2: AGENT */}
        <g>
          <rect x="16" y="286" width="184" height="102" rx="8" fill="#FFFFFF" stroke="#D9DEE5" strokeWidth="1.2" />
          <circle cx="30" cy="304" r="3.5" fill="#2563EB" />
          <text x="40" y="307.5" fill="#667085" fontSize="10" fontFamily="JetBrains Mono Variable, monospace" fontWeight="600" letterSpacing="0.04em">
            AGENT KEY
          </text>
          <text x="28" y="329" fill="#0F1419" fontSize="13.5" fontFamily="Inter Variable, sans-serif" fontWeight="600">
            Scoped Session Key
          </text>
          <text x="28" y="349" fill="#067647" fontSize="10.8" fontFamily="JetBrains Mono Variable, monospace" fontWeight="600">
            0 tUSD8 held (gas only)
          </text>
          <text x="28" y="368" fill="#475467" fontSize="11" fontFamily="Inter Variable, sans-serif">
            Bills &amp; HTTP 402 via mandate
          </text>
        </g>

        {/* NODE 3: MANDATE VAULT */}
        <g>
          <rect x="236" y="106" width="196" height="192" rx="8" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.5" />
          <path d="M 237 114 Q 237 107 244 107 L 424 107 Q 431 107 431 114 L 431 132 L 237 132 Z" fill="#F0FDFA" />
          <line x1="237" y1="132" x2="431" y2="132" stroke="#CCFBF1" strokeWidth="1" />
          <circle cx="250" cy="119.5" r="3.5" fill="#0F766E" />
          <text x="260" y="123" fill="#0F766E" fontSize="10" fontFamily="JetBrains Mono Variable, monospace" fontWeight="600" letterSpacing="0.04em">
            MANDATEVAULT.SOL
          </text>

          <text x="250" y="152" fill="#0F1419" fontSize="13.5" fontFamily="Inter Variable, sans-serif" fontWeight="600">
            On-Chain Guardrails
          </text>

          <line x1="250" y1="164" x2="418" y2="164" stroke="#EAECF0" strokeWidth="1" />
          <text x="250" y="182" fill="#667085" fontSize="11" fontFamily="Inter Variable, sans-serif">Auto-pay</text>
          <text x="418" y="182" textAnchor="end" fill="#0F1419" fontSize="11" fontFamily="JetBrains Mono Variable, monospace" fontWeight="600">≤ 2.00 tUSD8</text>

          <line x1="250" y1="191" x2="418" y2="191" stroke="#F2F4F7" strokeWidth="1" />
          <text x="250" y="209" fill="#667085" fontSize="11" fontFamily="Inter Variable, sans-serif">Hard cap</text>
          <text x="418" y="209" textAnchor="end" fill="#0F1419" fontSize="11" fontFamily="JetBrains Mono Variable, monospace" fontWeight="600">≤ 4.00 / tx</text>

          <line x1="250" y1="218" x2="418" y2="218" stroke="#F2F4F7" strokeWidth="1" />
          <text x="250" y="236" fill="#667085" fontSize="11" fontFamily="Inter Variable, sans-serif">Budget</text>
          <text x="418" y="236" textAnchor="end" fill="#0F1419" fontSize="11" fontFamily="JetBrains Mono Variable, monospace" fontWeight="600">6.00 / 24h</text>

          <line x1="250" y1="245" x2="418" y2="245" stroke="#F2F4F7" strokeWidth="1" />
          <text x="250" y="263" fill="#667085" fontSize="11" fontFamily="Inter Variable, sans-serif">Payees</text>
          <text x="418" y="263" textAnchor="end" fill="#067647" fontSize="11" fontFamily="JetBrains Mono Variable, monospace" fontWeight="600">Verified list</text>

          <line x1="250" y1="272" x2="418" y2="272" stroke="#F2F4F7" strokeWidth="1" />
          <text x="250" y="289" fill="#667085" fontSize="11" fontFamily="Inter Variable, sans-serif">Replay</text>
          <text x="418" y="289" textAnchor="end" fill="#0F1419" fontSize="11" fontFamily="JetBrains Mono Variable, monospace" fontWeight="600">refUsed once</text>
        </g>

        {/* NODE 4: PAYEE + REGISTRY + INVOICEBOOK */}
        <g>
          <rect x="516" y="20" width="172" height="156" rx="8" fill="#FFFFFF" stroke="#ABEFC6" strokeWidth="1.2" />
          <circle cx="530" cy="38" r="3.5" fill="#12B76A" />
          <text x="540" y="41.5" fill="#067647" fontSize="10" fontFamily="JetBrains Mono Variable, monospace" fontWeight="600" letterSpacing="0.04em">
            VERIFIED PAYEE
          </text>
          <text x="528" y="63" fill="#0F1419" fontSize="13.5" fontFamily="Inter Variable, sans-serif" fontWeight="600">
            Registry &amp; Invoices
          </text>
          <rect x="528" y="75" width="148" height="24" rx="4" fill="#ECFDF3" stroke="#ABEFC6" strokeWidth="1" />
          <text x="602" y="90.5" textAnchor="middle" fill="#067647" fontSize="10.2" fontFamily="JetBrains Mono Variable, monospace" fontWeight="600">
            acme-cloud · verified
          </text>
          <text x="528" y="119" fill="#475467" fontSize="11" fontFamily="Inter Variable, sans-serif">
            PayeeRegistry confirm()
          </text>
          <text x="528" y="137" fill="#475467" fontSize="11" fontFamily="Inter Variable, sans-serif">
            InvoiceBook one-shot pay
          </text>
          <text x="528" y="158" fill="#667085" fontSize="10.2" fontFamily="JetBrains Mono Variable, monospace">
            emit PaymentExecuted
          </text>
        </g>

        {/* NODE 5: ON-CHAIN REVERT */}
        <g>
          <rect x="516" y="286" width="172" height="102" rx="8" fill="#FEF3F2" stroke="#FECDCA" strokeWidth="1.2" />
          <circle cx="530" cy="304" r="3.5" fill="#F04438" />
          <text x="540" y="307.5" fill="#B42318" fontSize="10" fontFamily="JetBrains Mono Variable, monospace" fontWeight="600" letterSpacing="0.04em">
            REVERTED ON-CHAIN
          </text>
          <text x="528" y="329" fill="#7A271A" fontSize="11" fontFamily="JetBrains Mono Variable, monospace" fontWeight="500">
            PayeeMismatch()
          </text>
          <text x="528" y="348" fill="#7A271A" fontSize="11" fontFamily="JetBrains Mono Variable, monospace" fontWeight="500">
            PayeeNotAllowed()
          </text>
          <text x="528" y="367" fill="#7A271A" fontSize="11" fontFamily="JetBrains Mono Variable, monospace" fontWeight="500">
            OverPerTxCap()
          </text>
        </g>
      </svg>

      <div className="diagram-legend">
        <span>
          <i className="leg-dot leg-emerald" />
          Autonomous settlement
        </span>
        <span>
          <i className="leg-dot leg-amber" />
          Reserved for owner approval
        </span>
        <span>
          <i className="leg-dot leg-danger" />
          Reverted by contract
        </span>
      </div>
    </div>
  );
}
