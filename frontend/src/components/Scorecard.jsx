
import { ClipboardList } from "lucide-react";

function Scorecard({ batters = [], bowlers = [], extras = null }) {
  return (
    <div className="scorecard">
      <div className="feed-heading">
        <ClipboardList size={20} aria-hidden="true" />
        <h2>Match Scorecard</h2>
      </div>

      {/* Batting statistics */}
      <section className="scorecard-section">
        <h3>Batting</h3>

        <div className="table-wrapper">
          <table className="stats-table">
            <thead>
              <tr>
                <th scope="col">Batter</th>
                <th scope="col">R</th>
                <th scope="col">B</th>
                <th scope="col">4s</th>
                <th scope="col">6s</th>
                <th scope="col">SR</th>
              </tr>
            </thead>

            <tbody>
              {batters.length === 0 ? (
                <tr>
                  <td colSpan={6}>No batting data available.</td>
                </tr>
              ) : (
                batters.map((batter) => (
                  <tr key={batter.id}>
                    <td>{batter.name}</td>
                    <td>{batter.runs}</td>
                    <td>{batter.balls}</td>
                    <td>{batter.fours}</td>
                    <td>{batter.sixes}</td>
                    <td>{batter.strikeRate}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bowling statistics */}
      <section className="scorecard-section">
        <h3>Bowling</h3>

        <div className="table-wrapper">
          <table className="stats-table">
            <thead>
              <tr>
                <th scope="col">Bowler</th>
                <th scope="col">O</th>
                <th scope="col">R</th>
                <th scope="col">W</th>
                <th scope="col">Econ</th>
              </tr>
            </thead>

            <tbody>
              {bowlers.length === 0 ? (
                <tr>
                  <td colSpan={5}>No bowling data available.</td>
                </tr>
              ) : (
                bowlers.map((bowler) => (
                  <tr key={bowler.id}>
                    <td>{bowler.name}</td>
                    <td>{bowler.overs}</td>
                    <td>{bowler.runs}</td>
                    <td>{bowler.wickets}</td>
                    <td>{bowler.economy}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Extra runs */}
      <section className="scorecard-section">
        <h3>Extras</h3>

        {extras ? (
          <p>
            {extras.total} (Wd: {extras.wides}, Nb: {extras.noBalls},
            B: {extras.byes}, Lb: {extras.legByes},
            Other: {extras.other})
          </p>
        ) : (
          <p>Not available yet.</p>
        )}
      </section>
    </div>
  );
}

export default Scorecard;
