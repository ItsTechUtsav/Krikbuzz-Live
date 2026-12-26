const MATCH_CONFIG = {
  oversPerInnings: 10,
  ballsPerOver: 6,
  maxWickets: 10,
  maxOversPerBowler: 2,
  ballIntervalMs: 2500,
};

const TEAMS = {
  India: {
    shortName: "IND",

    battingOrder: [
      "Rohit Sharma",
      "Shubman Gill",
      "Virat Kohli",
      "Suryakumar Yadav",
      "Rishabh Pant",
      "Hardik Pandya",
      "Ravindra Jadeja",
      "Axar Patel",
      "Kuldeep Yadav",
      "Jasprit Bumrah",
      "Mohammed Siraj",
    ],

    bowlingOrder: [
      "Jasprit Bumrah",
      "Mohammed Siraj",
      "Hardik Pandya",
      "Ravindra Jadeja",
      "Kuldeep Yadav",
    ],
  },

  Australia: {
    shortName: "AUS",

    battingOrder: [
      "Travis Head",
      "Mitchell Marsh",
      "Steve Smith",
      "Glenn Maxwell",
      "Marcus Stoinis",
      "Josh Inglis",
      "Tim David",
      "Pat Cummins",
      "Mitchell Starc",
      "Adam Zampa",
      "Josh Hazlewood",
    ],

    bowlingOrder: [
      "Mitchell Starc",
      "Josh Hazlewood",
      "Pat Cummins",
      "Adam Zampa",
      "Glenn Maxwell",
    ],
  },
};

module.exports = {
  MATCH_CONFIG,
  TEAMS,
};