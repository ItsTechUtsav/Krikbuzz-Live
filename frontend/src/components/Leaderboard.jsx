import { Trophy } from "lucide-react";

function Leaderboard({ entries = [] }) {
  return (
    <section className="leaderboard">
      <div className="feed-heading">
        <Trophy size={20} aria-hidden="true" />
        <h2>Live Leaderboard</h2>
      </div>

      <div className="table-wrapper">
        <table className="stats-table leaderboard-table">
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Fan</th>
              <th scope="col">Points</th>
            </tr>
          </thead>

          <tbody>
            {entries.length === 0 ? (
              <tr>
                <td colSpan={3}>
                  No leaderboard entries yet.
                </td>
              </tr>
            ) : (
              entries.map((entry) => (
                <tr key={entry.userId}>
                  <td>#{entry.rank}</td>
                  <td>{entry.name}</td>
                  <td>{entry.points}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default Leaderboard;