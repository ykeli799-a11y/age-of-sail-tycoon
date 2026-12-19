import { beforeEach, describe, expect, it, vi } from 'vitest';

const values = new Map<string, string>();

beforeEach(() => {
  vi.resetModules();
  values.clear();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
});

describe('unified quarterly transport integration', () => {
  it('dispatches AI fleets and reconciles each rival cash balance across consecutive quarters', async () => {
    const { default: state } = await import('./state');
    const { runUnifiedTransportQuarter } = await import('./unifiedTransportQuarter');

    const initialCash = new Map(
      state.aiCompanies.map((company) => [company.id, company.cash]),
    );

    runUnifiedTransportQuarter(1);

    const firstQuarterReports = state.aiCompanyQuarterlyReports.filter(
      (report) => report.quarter === 1,
    );
    expect(firstQuarterReports).toHaveLength(state.aiCompanies.length);
    expect(state.aiCompanies.some((company) => company.fleetShipIds.length > 0)).toBe(true);

    for (const company of state.aiCompanies) {
      const report = firstQuarterReports.find((item) => item.companyId === company.id);
      expect(report).toBeDefined();
      expect(company.cash).toBeCloseTo(
        (initialCash.get(company.id) ?? 0) + (report?.profit ?? 0),
        8,
      );
      expect(company.totalRevenue).toBe(report?.revenue);
      expect(company.lastQuarterProfit).toBe(report?.profit);
    }

    const secondQuarterOpeningCash = new Map(
      state.aiCompanies.map((company) => [company.id, company.cash]),
    );

    runUnifiedTransportQuarter(2);

    const secondQuarterReports = state.aiCompanyQuarterlyReports.filter(
      (report) => report.quarter === 2,
    );
    expect(secondQuarterReports).toHaveLength(state.aiCompanies.length);

    for (const company of state.aiCompanies) {
      const report = secondQuarterReports.find((item) => item.companyId === company.id);
      expect(report).toBeDefined();
      expect(company.cash).toBeCloseTo(
        (secondQuarterOpeningCash.get(company.id) ?? 0) + (report?.profit ?? 0),
        8,
      );
      expect(company.totalRevenue).toBeGreaterThanOrEqual(report?.revenue ?? 0);
    }
  });
});
