/**
 * Real-world specification for Korail KTX-Sancheon (110000 series, 10-car formation).
 * Sources: Korail / Hyundai Rotem published specifications.
 *  - Formation: 10 cars (2 power cars + 8 articulated passenger coaches, 2M8T)
 *  - Total length: 201.0 m (power car 22.6 m, intermediate coach ~19.475 m)
 *  - Body width: 2.97 m, Roof height: 3.50 m (power car ~4.10 m), Gauge: 1.435 m
 *  - Mass: 403 tonnes (tare) / ~430 tonnes (loaded)
 *  - Rated power: 8,800 kW (8 x 1,100 kW traction motors)
 *  - Max operating speed: 300 km/h (design 330 km/h)
 *  - Starting acceleration: 0.65 m/s² (2.34 km/h/s)
 *  - Max service deceleration: 0.80 m/s², Emergency deceleration: 1.12 m/s²
 */
export interface KtxTrainSpec {
  code: string
  name: string
  en: string
  series: string
  formationNumber: string
  carCount: number
  powerCarLength: number
  coachLength: number
  totalLength: number
  width: number
  height: number
  floorHeight: number
  gauge: number
  wireHeight: number
  massTonnes: number
  ratedPowerKw: number
  maxSpeedKmh: number
  designSpeedKmh: number
  startAccelMs2: number
  maxServiceBrakeMs2: number
  emergencyBrakeMs2: number
  /** Visual palette */
  colors: {
    body: number
    blueStripe: number
    darkBlue: number
    windowBand: number
    roof: number
    underframe: number
    seatEconomy: number
    seatFirst: number
    interiorWall: number
    floor: number
  }
}

export const KTX_SANCHEON: KtxTrainSpec = {
  code: 'KTX-SANCHEON',
  name: 'KTX-산천 (110000호대)',
  en: 'KTX-Sancheon (110000 Series)',
  series: '110000',
  formationNumber: '104호기',
  carCount: 10,
  powerCarLength: 22.6,
  coachLength: 19.475,
  totalLength: 201.0,
  width: 2.97,
  height: 3.65,
  floorHeight: 1.25,
  gauge: 1.435,
  wireHeight: 5.2,
  massTonnes: 420,
  ratedPowerKw: 8800,
  maxSpeedKmh: 300,
  designSpeedKmh: 330,
  startAccelMs2: 0.65,
  maxServiceBrakeMs2: 0.80,
  emergencyBrakeMs2: 1.12,
  colors: {
    body: 0xeef3f8,
    blueStripe: 0x0052a4,
    darkBlue: 0x0a254d,
    windowBand: 0x162233,
    roof: 0xc5ced8,
    underframe: 0x262e38,
    seatEconomy: 0x28568f,
    seatFirst: 0x6b3a4f,
    interiorWall: 0xe8edf2,
    floor: 0x4b5563,
  },
}

/** Longitudinal center offset (m) of each car (0 = front power car, 9 = rear power car) from formation center */
export function carCenterOffsets(spec: KtxTrainSpec): { offset: number; length: number; isPower: boolean; index: number }[] {
  const cars: { offset: number; length: number; isPower: boolean; index: number }[] = []
  let cursor = spec.totalLength / 2
  for (let i = 0; i < spec.carCount; i++) {
    const isPower = i === 0 || i === spec.carCount - 1
    const length = isPower ? spec.powerCarLength : spec.coachLength
    const center = cursor - length / 2
    cars.push({ offset: center, length, isPower, index: i })
    cursor -= length
  }
  return cars
}
