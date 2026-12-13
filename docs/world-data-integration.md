# World simulation direction

## Confirmed game direction

- The world map is the primary game screen and information surface.
- Remove the fixed three-ship player fleet and all ship status-card / voyage-box UI.
- No manually dispatched individual ships. Player-owned and NPC-owned ships operate automatically under their companies' operating policies.
- Ships, routes, ports, events and company activity should be represented directly on the world map. Selecting an object opens contextual details; it must not create a permanent fleet dashboard.
- The simulation is semi-real-time. The world clock and simulation continue by default. Entering a player operation pauses the simulation; resuming the world continues it.
- Quarterly reports remain the way to inspect detailed company performance, including every NPC merchant company.

## Current implementation after this change

- Removed the fixed three-vessel demo and the fleet information panel from the main screen.
- Removed manual start / pause / replay voyage controls.
- The world clock now advances continuously at 10 in-game minutes per real second.
- Selecting a port pauses the world; the player resumes with the contextual resume control.
- Original 130 port records and original world map assets remain the source of geography and port data.

## Not implemented yet

- Automatic company fleet generation and routing for player and NPC companies.
- Automatic passenger and cargo demand, loading, unloading, revenue and operating costs.
- Company operating policies, random world events, map news and quarterly financial reports.
- Dynamic ship markers and route overlays for all companies.

The current map is therefore the new simulation foundation, not a completed automatic shipping simulation. Do not reintroduce a fixed three-ship demonstration fleet or ship status boxes as a workaround.
