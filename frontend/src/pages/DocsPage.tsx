import { Link } from 'react-router-dom';
import { ControlsTable } from '../features/simulation/Overlays';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-6 text-slate-600">{children}</div>
    </section>
  );
}

export function DocsPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <div className="mx-auto max-w-3xl px-6 py-12">
        <Link to="/" className="text-sm text-blue-800 hover:underline">
          ← Home
        </Link>
        <h1 className="mt-4 text-3xl font-semibold">Documentation</h1>
        <p className="mt-2 text-sm text-slate-500">MICHI simulator · Phase 2 (traffic, pedestrians, rules, navigation, environment)</p>

        <Section title="Controls">
          <ControlsTable />
        </Section>

        <Section title="The map">
          <p>
            A fictional neighbourhood, Sakuragaoka (420 m × 340 m). A 2-lane ring road (40 km/h) forms an 880 m driving
            loop. A 4-lane arterial, Sakura-dōri (50 km/h), crosses it east–west and meets a residential Zone-30 street at
            a signalised four-way intersection. The terminating arms of T-junctions are controlled by 止まれ stop signs.
            Features include a convenience store with car park, a coin-parking lot, a vending-machine corner, a bus stop,
            a park, utility poles with overhead cables and mid-block zebra crossings with advance diamond markings.
          </p>
        </Section>

        <Section title="Traffic, pedestrians and rules (Phase 2)">
          <p>
            AI cars follow lanes on the left, stop at red lights and 止まれ lines, yield when turning right and give way to
            pedestrians. Pedestrians walk the sidewalks and cross at zebra crossings, obeying pedestrian signals at the main
            junction. Your driving is scored against Japanese rules with demerit points (違反点数) and fines (反則金); the
            figures follow the published schedule for ordinary cars and are for education and feedback only.
          </p>
          <p>
            Choose a destination under the map to get a route and turn-by-turn directions. Time of day (day, dusk, night) and
            weather (clear, rain, fog) can be set before driving or from the pause menu; rain reduces tyre grip.
          </p>
        </Section>

        <Section title="Coordinate system and units">
          <p>
            Three.js right-handed, Y up; 1 unit = 1 m. The ground plane is X/Z with north = −Z and east = +X. Vehicle yaw
            0 faces +Z; positive yaw rate is a left turn. All internal quantities are SI (m, s, m/s, rad). Speeds shown to
            the driver are in km/h. Compass heading in telemetry: 0° = north, 90° = east.
          </p>
        </Section>

        <Section title="Simulation timing">
          <p>
            Physics runs at a fixed 120 Hz independent of the rendering frame rate. Telemetry is sampled every 6th step
            (20 Hz) and behavioural events are stamped with the simulation time of the step in which they were detected.
            If the browser drops frames the simulation catches up (up to 0.25 s per frame), so samples are delayed rather
            than lost. Pausing freezes simulation time.
          </p>
        </Section>

        <Section title="What is recorded (in-browser, Phase 1)">
          <p>
            Telemetry: position, heading, speed, longitudinal/lateral acceleration, yaw rate, steering, pedal commands,
            handbrake, gear, road/lane, posted limit, distance and damage. Events: collisions, hard braking, sudden
            acceleration, speeding episodes, stop-line crossings, red-light violations, entering on yellow, stopping at red
            (with wait time), stop-sign compliance/violation, off-road and wrong-side episodes, lane changes, resets and
            pause/resume. Data can be downloaded from the end-of-session screen. Nothing is uploaded in Phase 1.
          </p>
        </Section>

        <Section title="Known limitations">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Vehicle dynamics use a planar bicycle model with linear tyres, friction-circle saturation and load transfer.
              Parameters are engineering estimates for a generic compact car and have not been validated against real
              vehicles.
            </li>
            <li>Collisions are resolved in 2-D against static obstacles; there is no vertical crash physics.</li>
            <li>Keyboard input is digital and is ramp-shaped into pedal and steering commands; it is not a wheel and pedals.</li>
            <li>AI cars do not change lanes or overtake; pedestrians do not avoid one another.</li>
            <li>No back end, accounts or persistence yet (Phases 3–4).</li>
            <li>Japanese text on signs uses the computer's installed Japanese fonts.</li>
          </ul>
        </Section>
      </div>
    </div>
  );
}
