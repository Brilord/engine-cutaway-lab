# Physics validation (2.9)

The prior W16 stock chassis stalled at ~381 km/h in sixth gear because drive torque was tapered 3.5% before redline, before the automatic upshift threshold. The same flaw held the Elantra N near 230 km/h in fifth. A narrow redline cut now starts above the normal shift threshold, and electronic speed control separately reduces throttle/fuel. It does not teleport the vehicle to a speed or brake it against an external downhill force.

Standard Bugatti Chiron (1,500 PS) modes use published 420 km/h Top Speed and 380 km/h EB/Autobahn/Handling limits. Top Speed defaults on for this educational lab. Cd is 0.36, 0.40 (0.39 above 180 km/h in road mode), and 0.41 respectively; frontal area remains an estimate. Progressive air-brake drag blends toward Cd 0.60 under heavy, high-speed braking. Seven effective ratios are derived from published rated-RPM speeds rather than exact internal gear ratios. No claim about Super Sport or a record car is made.

An additional quadratic equivalent road-loss term is fitted to the Chiron's published 0–400 time. It is not a measured tire rolling coefficient; it aggregates unknown speed-dependent tire/driveline losses. Primary 0–100 and the new 0–400 are fit targets; 0–200, 0–300 and high-speed braking distances are comparisons. Exact wing motion, dynamic lift, tire load sensitivity and OEM firmware are not simulated. Stock ECU knock suppression is implicit in the rated curve; ordinary modeled knock risk no longer causes continuous damage to a healthy stock motor. High temperature, oil starvation and excessive knock risk can still damage it.

Hyundai's published N DCT family 250 km/h and BMW EU 250 km/h limits are used. Mustang 155 mph and Prius 115 mph are related-trim governed speeds, not independently measured for the exact convertible/LE. All displayed top speeds are live simulated results, not reference values copied into telemetry. Sources are linked in app.

## Tests
- Each of the 31 educational engines (including all seven series hybrids) and five real vehicles runs a named cold-start, 45 s acceleration, coast, brake, ignition-off scenario. Aircraft and marine preset checks are stationary shaft bench tests, not fictional road vehicle benchmarks.
- Per-step assertions: finite state, RPM/gear/health/distance bounds, fuel and oxygen conservation, wheel power bound, thermal energy balance and battery range; motor recovery checked when applicable.
- Each of the five real vehicles has a 120-second full-pedal top-speed/cooling/gear stability regression. Chiron road and handling mode tested separately; 0–400 and braking from 200/300/400 km/h reported with numerical errors.
- Existing launch, fuel, braking, hybrid, turbo, transmission and cooling unit tests retained.
- The Lab → Tests panel runs the same system checks on current/all models; real vehicle profile's Run performance tests also reports top speed, high-speed braking and calibration status. Test results exceeding 10% against a published comparison are flagged; passing software invariants does not prove vehicle-level accuracy.

Run `npm test`, `npm run build`, `node scripts/smoke.mjs`.
