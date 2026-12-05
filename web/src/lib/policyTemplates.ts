import type { MessageKey } from "@/i18n/types.ts";

export type PolicyTemplateId = "saas" | "gpu" | "micro" | "strict";

export interface PolicyTemplate {
  id: PolicyTemplateId;
  nameKey: MessageKey;
  defaultLabel: string;
  perTx: string;
  budget: string;
  threshold: string;
  hours: string;
  days: string;
  verified: boolean;
  payees: string;
  perTxNum: number;
  budgetNum: number;
  thresholdNum: number;
}

export const POLICY_TEMPLATES: readonly PolicyTemplate[] = [
  {
    id: "saas",
    nameKey: "templates.saas.name",
    defaultLabel: "SaaS bills agent",
    perTx: "5",
    budget: "20",
    threshold: "3",
    hours: "24",
    days: "30",
    verified: true,
    payees: "acme-cloud",
    perTxNum: 5,
    budgetNum: 20,
    thresholdNum: 3,
  },
  {
    id: "gpu",
    nameKey: "templates.gpu.name",
    defaultLabel: "GPU compute runner",
    perTx: "25",
    budget: "100",
    threshold: "10",
    hours: "24",
    days: "30",
    verified: true,
    payees: "gpu-minutes",
    perTxNum: 25,
    budgetNum: 100,
    thresholdNum: 10,
  },
  {
    id: "micro",
    nameKey: "templates.micro.name",
    defaultLabel: "x402 micro-API agent",
    perTx: "0.5",
    budget: "15",
    threshold: "0.5",
    hours: "24",
    days: "14",
    verified: true,
    payees: "gpu-minutes",
    perTxNum: 0.5,
    budgetNum: 15,
    thresholdNum: 0.5,
  },
  {
    id: "strict",
    nameKey: "templates.strict.name",
    defaultLabel: "Strict approval-first",
    perTx: "10",
    budget: "50",
    threshold: "0",
    hours: "24",
    days: "7",
    verified: true,
    payees: "acme-cloud, gpu-minutes",
    perTxNum: 10,
    budgetNum: 50,
    thresholdNum: 0,
  },
] as const;
