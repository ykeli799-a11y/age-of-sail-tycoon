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

  it('keeps AI cash, cumulative accounts, and fleet assignments consistent over eight quarters', async () => {
    const { default: state } = await import('./state');
    const { runUnifiedTransportQuarter } = await import('./unifiedTransportQuarter');

    const revenueByCompany = new Map(state.aiCompanies.map((company) => [company.id, 0]));
    const profitByCompany = new Map(state.aiCompanies.map((company) => [company.id, 0]));
    const completedByCompany = new Map(state.aiCompanies.map((company) => [company.id, 0]));
    const companiesWithCompletedTrips = new Set<string>();

    for (let quarter = 1; quarter <= 8; quarter += 1) {
      const openingCash = new Map(
        state.aiCompanies.map((company) => [company.id, company.cash]),
      );

      runUnifiedTransportQuarter(quarter);

      const reports = state.aiCompanyQuarterlyReports.filter(
        (report) => report.quarter === quarter,
      );
      expect(reports).toHaveLength(state.aiCompanies.length);

      for (const company of state.aiCompanies) {
        const report = reports.find((item) => item.companyId === company.id);
        expect(report).toBeDefined();
        expect(company.cash).toBeCloseTo(
          (openingCash.get(company.id) ?? 0) + (report?.profit ?? 0),
          8,
        );

        revenueByCompany.set(company.id,
          (revenueByCompany.get(company.id) ?? 0) + (report?.revenue ?? 0));
        profitByCompany.set(company.id,
          (profitByCompany.get(company.id) ?? 0) + (report?.profit ?? 0));
        completedByCompany.set(company.id,
          (completedByCompany.get(company.id) ?? 0) + (report?.completedVoyages ?? 0));

        if ((report?.completedVoyages ?? 0) > 0) {
          companiesWithCompletedTrips.add(company.id);
        }

        expect(company.fleetShipIds.length).toBeGreaterThan(0);
        expect(company.fleetVoyages.every((voyage) =>
          voyage.shipIndex >= 0 && voyage.shipIndex < company.fleetShipIds.length
        )).toBe(true);
      }
    }

    for (const company of state.aiCompanies) {
      expect(company.totalRevenue).toBeCloseTo(revenueByCompany.get(company.id) ?? 0, 8);
      expect(company.totalProfit).toBeCloseTo(profitByCompany.get(company.id) ?? 0, 8);
      expect(company.completedVoyages).toBe(completedByCompany.get(company.id) ?? 0);
      expect(company.totalRevenue).toBeGreaterThan(0);
      expect(company.completedVoyages).toBeGreaterThan(0);
    }

    expect(companiesWithCompletedTrips.size).toBe(state.aiCompanies.length);
  });

  it('keeps rival finances and fleet indexes stable over thirty-two quarters', async () => {
    const { default: state } = await import('./state');
    const { runUnifiedTransportQuarter } = await import('./unifiedTransportQuarter');

    for (let quarter = 1; quarter <= 32; quarter += 1) {
      runUnifiedTransportQuarter(quarter);

      for (const company of state.aiCompanies) {
        expect(Number.isFinite(company.cash)).toBe(true);
        expect(company.cash).toBeGreaterThanOrEqual(0);
        expect(company.fleetShipIds.length).toBeLessThanOrEqual(41);
        expect(company.fleetShipIds.every((shipId) => Boolean(shipId))).toBe(true);

        const activeShipIndexes = company.fleetVoyages.map((voyage) => voyage.shipIndex);
        expect(new Set(activeShipIndexes).size).toBe(activeShipIndexes.length);
        expect(company.fleetVoyages.every((voyage) =>
          Number.isInteger(voyage.shipIndex) &&
          voyage.shipIndex >= 0 &&
          voyage.shipIndex < company.fleetShipIds.length &&
          company.fleetShipIds[voyage.shipIndex] === voyage.shipId
        )).toBe(true);
      }
    }
  });


  it('persists the player ship and onboard passengers across quarter settlement', async () => {
    const { default: state } = await import('./state');
    const { runUnifiedTransportQuarter } = await import('./unifiedTransportQuarter');

    state.tradeBasePortId = '1';
    state.fleets['1'].ships[0].portId = '1';
    state.tradeVoyages = [{
      shipNumber: 0,
      originPortId: '1',
      destinationPortId: '2',
      status: 'outbound',
      elapsedDays: 0,
      travelDays: 100,
      daysRemaining: 100,
      passengersOnboard: 2,
      freightOnboard: 0,
      passengerFareOnboard: 50,
      freightFareOnboard: 0,
      operatingCostOnboard: 12,
      purchaseCost: 0,
      revenue: 0,
    }];

    const openingCash = state.gold;
    runUnifiedTransportQuarter(1);

    expect(state.gold).toBe(openingCash);
    expect(state.tradeVoyages[0]).toMatchObject({
      status: 'outbound',
      daysRemaining: 10,
      passengersOnboard: 2,
      passengerFareOnboard: 50,
      operatingCostOnboard: 12,
    });
    expect(state.fleets['1'].ships[0].portId).toBe('1');

    runUnifiedTransportQuarter(2);

    expect(state.gold).toBeGreaterThanOrEqual(openingCash + 88);
    expect(state.tradeReports.some((report) =>
      report.revenue >= 88 && report.passengerCount === 2
    )).toBe(true);
    expect(state.tradeVoyages[0].passengersOnboard).not.toBe(2);
  });
});
