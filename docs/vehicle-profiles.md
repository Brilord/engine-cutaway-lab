# Real vehicle specifications and model provenance

The selected model is a data-driven educational approximation, using publicly published data rather than measured manufacturer maps. All masses are base masses; the separate payload defaults to 75 kg. No OEM CAD or trademarks as graphical assets are used. Output ratings are in kW internally; SAE mechanical hp × 0.745699872, lb × 0.45359237, lb-ft × 1.355817948. Bugatti specifies 1,103 kW / 1,500 metric PS, not 1,500 mechanical hp.

| Profile | Mass basis | Rated engine kW / Nm | Transmission |
|---|---|---|---|
| Hyundai 2025 Elantra N DCT US | 3,296 lb manufacturer curb | 205.8 / 391.8 | 8 DCT; dual final drives |
| BMW 2025 M340i xDrive EU | 1,725 kg DIN | 275 / 500 | 8 automatic |
| Ford 2024 Mustang GT convertible Performance package / active exhaust | 4,096 lb measured by MotorTrend | 362.4 / 566.7 | 10 automatic, 3.55 axle |
| Bugatti standard Chiron | 1,995 kg DIN empty | 1,103 / 1,600 | 7 DCT, total ratios inferred |
| Toyota 2024 Prius LE FWD US | 3,097 lb manufacturer curb | 111.9 / 188.5; combined 144.7 kW | planetary e-CVT system equivalent |

## Sources

- Hyundai: [2025 US product specs](https://www.hyundaiusa.com/us/en/vehicles/2025-elantra-n/n), [Canadian gearbox-family data](https://www.hyundaicanada.com/fr/showroom/2024/elantra-n/specs), [2025 MotorTrend car test](https://www.motortrend.com/reviews/2025-hyundai-elantra-n-dct-first-test-review). Canadian site may show a subsequent year of the same gearbox family; exact 2025 US internal ratio confirmation is not claimed.
- BMW: [May 2024 EU technical data, pp. 13–14](https://www.press.bmwgroup.com/global/article/attachment/T0442333EN/620072#page=13). DIN vs EU mass distinguished; mild hybrid assistance not modeled separately.
- Ford: [2024 technical sheet](https://media.ford.com/content/dam/fordmedia/North%20America/US/2022/09/14/2024-mustang-technical-specifications.pdf), [MotorTrend actual convertible test](https://www.motortrend.com/features/2024-ford-mustang-gt-dark-horse-ecoboost-s650-0-60-mph-quarter-mile-acceleration). Test-car mass, weight distribution, power and acceleration refer to the same tested trim; this is not the lighter base fastback.
- Bugatti: [Chiron manufacturer technical sheet](https://bugatti-newsroom.imgix.net/6670487131d99cf64fc74076/211122_BU_Chiron%20ENG-1.pdf), including 90, 150, 200, 260, 320, 390, 420 km/h at 6,700 RPM. Derived overall ratios make those reference speeds consistent with nominal rear tire radius; 7th reference includes a speed limit. No claim of exact internal ratios.
- Toyota: [2024 Prius US brochure](https://www.toyota.com/content/dam/toyota/brochures/pdf/2024/prius_ebrochure.pdf), [Toyota newsroom](https://pressroom.toyota.com/stunning-style-and-elevated-efficiency-the-2024-toyota-prius/), [secondary dealer final ratio listing](https://www.motorcarsofnashville.com/details-2024-toyota-prius-le-used-jtdacaau4r3039348.html). OEM combined 194 mechanical hp and 83 kW motor rating. Equivalent power-split controller uses assumptions about battery capacity (0.9 kWh), SOC window (30–80%), charge/discharge and tractive force. It does not show or solve a physical planetary gearset.

## Assumptions and validation

Tire radius is nominal wheel plus sidewall, not measured loaded rolling radius. Only BMW Cd × area is directly used from its technical sheet; Bugatti Cd is published, area estimated. Remaining CdA values, estimated torque curve points, boost, actual drag, rolling resistance, shift schedule, grip, CG and driveline losses are proxies. The stock-map output is bounded by published peak torque/power and estimated fuel thermal power × efficiency ceiling. The fixed-step benchmark uses same simulation as live driving, independent of browser refresh. A run reports time difference against the exact stated target unit; comparison conditions do not necessarily match real tests and no specific tolerance is promised.
