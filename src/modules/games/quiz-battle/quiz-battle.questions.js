const { CATEGORIES } = require('./quiz-battle.constants');

const QUESTION_BANK = [
  // Science (10)
  { id: 'sci_1', category: 'Science', difficulty: 'Easy', text: 'Which planet has the highest surface temperature in our solar system?', options: ['Mercury', 'Venus', 'Mars', 'Jupiter'], correctOptionIndex: 1, explanation: 'Venus has a thick CO2 atmosphere creating a runaway greenhouse effect (~465°C).' },
  { id: 'sci_2', category: 'Science', difficulty: 'Easy', text: 'What is the chemical symbol for Gold?', options: ['Ag', 'Gd', 'Au', 'Go'], correctOptionIndex: 2, explanation: 'Au comes from the Latin word for gold, "aurum".' },
  { id: 'sci_3', category: 'Science', difficulty: 'Medium', text: 'Which organelle is known as the powerhouse of the cell?', options: ['Ribosome', 'Golgi apparatus', 'Mitochondria', 'Lysosome'], correctOptionIndex: 2, explanation: 'Mitochondria generate most of the cell’s supply of ATP.' },
  { id: 'sci_4', category: 'Science', difficulty: 'Medium', text: 'What gas makes up roughly 78% of Earth’s atmosphere?', options: ['Oxygen', 'Nitrogen', 'Carbon Dioxide', 'Argon'], correctOptionIndex: 1, explanation: 'Earth’s atmosphere is ~78% nitrogen and ~21% oxygen.' },
  { id: 'sci_5', category: 'Science', difficulty: 'Medium', text: 'How many bones are in the adult human body?', options: ['186', '206', '226', '256'], correctOptionIndex: 1, explanation: 'An adult human skeleton consists of 206 bones.' },
  { id: 'sci_6', category: 'Science', difficulty: 'Hard', text: 'What is the rarest naturally occurring element in Earth’s crust?', options: ['Astatine', 'Francium', 'Osmium', 'Rhenium'], correctOptionIndex: 0, explanation: 'Astatine is estimated to have less than 30 grams in Earth’s crust at any time.' },
  { id: 'sci_7', category: 'Science', difficulty: 'Easy', text: 'At what temperature are Celsius and Fahrenheit equal?', options: ['-32°', '-40°', '0°', '-273°'], correctOptionIndex: 1, explanation: '-40°C is equal to -40°F.' },
  { id: 'sci_8', category: 'Science', difficulty: 'Medium', text: 'Which subatomic particle carries a negative electric charge?', options: ['Proton', 'Neutron', 'Electron', 'Photon'], correctOptionIndex: 2, explanation: 'Electrons carry a -1 elementary electric charge.' },
  { id: 'sci_9', category: 'Science', difficulty: 'Hard', text: 'What is the SI unit of electrical capacitance?', options: ['Henry', 'Farad', 'Weber', 'Tesla'], correctOptionIndex: 1, explanation: 'Capacitance is measured in Farads (F), named after Michael Faraday.' },
  { id: 'sci_10', category: 'Science', difficulty: 'Easy', text: 'What phenomenon bends light as it passes from air into water?', options: ['Diffraction', 'Refraction', 'Reflection', 'Dispersion'], correctOptionIndex: 1, explanation: 'Refraction occurs because light changes speed when entering a medium of different density.' },

  // Geography (10)
  { id: 'geo_1', category: 'Geography', difficulty: 'Easy', text: 'Which river flows through Cairo, Egypt?', options: ['Tigris', 'Euphrates', 'Nile', 'Congo'], correctOptionIndex: 2, explanation: 'The Nile River flows northward through Egypt and its capital, Cairo.' },
  { id: 'geo_2', category: 'Geography', difficulty: 'Easy', text: 'What is the smallest country in the world by land area?', options: ['Monaco', 'San Marino', 'Vatican City', 'Liechtenstein'], correctOptionIndex: 2, explanation: 'Vatican City covers just ~0.49 square kilometers.' },
  { id: 'geo_3', category: 'Geography', difficulty: 'Medium', text: 'Which mountain range separates Europe from Asia?', options: ['Alps', 'Ural Mountains', 'Caucasus', 'Carpathians'], correctOptionIndex: 1, explanation: 'The Ural Mountains run north-to-south through western Russia, forming a traditional boundary.' },
  { id: 'geo_4', category: 'Geography', difficulty: 'Medium', text: 'What is the capital city of Australia?', options: ['Sydney', 'Melbourne', 'Canberra', 'Brisbane'], correctOptionIndex: 2, explanation: 'Canberra was chosen as Australia’s capital in 1908 as a compromise between Sydney and Melbourne.' },
  { id: 'geo_5', category: 'Geography', difficulty: 'Hard', text: 'Which African country has the most pyramids?', options: ['Egypt', 'Sudan', 'Ethiopia', 'Libya'], correctOptionIndex: 1, explanation: 'Sudan has over 200 Nubian pyramids, more than Egypt.' },
  { id: 'geo_6', category: 'Geography', difficulty: 'Easy', text: 'Which ocean is the deepest on Earth?', options: ['Atlantic', 'Indian', 'Pacific', 'Arctic'], correctOptionIndex: 2, explanation: 'The Pacific Ocean contains the Mariana Trench, reaching nearly 11,000 meters deep.' },
  { id: 'geo_7', category: 'Geography', difficulty: 'Medium', text: 'Mount Kilimanjaro is located in which country?', options: ['Kenya', 'Tanzania', 'Uganda', 'Ethiopia'], correctOptionIndex: 1, explanation: 'Mount Kilimanjaro is in northeastern Tanzania.' },
  { id: 'geo_8', category: 'Geography', difficulty: 'Hard', text: 'Which city is the only major metropolis spanning two continents?', options: ['Cairo', 'Istanbul', 'Baku', 'Tbilisi'], correctOptionIndex: 1, explanation: 'Istanbul straddles the Bosphorus Strait between Europe and Asia.' },
  { id: 'geo_9', category: 'Geography', difficulty: 'Medium', text: 'Which desert is the largest hot desert in the world?', options: ['Gobi', 'Kalahari', 'Sahara', 'Arabian'], correctOptionIndex: 2, explanation: 'The Sahara Desert covers ~9.2 million square kilometers across North Africa.' },
  { id: 'geo_10', category: 'Geography', difficulty: 'Easy', text: 'Which country has the longest coastline in the world?', options: ['Russia', 'Indonesia', 'Canada', 'Australia'], correctOptionIndex: 2, explanation: 'Canada’s coastline exceeds 202,000 kilometers.' },

  // History (10)
  { id: 'his_1', category: 'History', difficulty: 'Easy', text: 'In which year did the Apollo 11 mission land humans on the Moon?', options: ['1965', '1969', '1971', '1973'], correctOptionIndex: 1, explanation: 'Neil Armstrong and Buzz Aldrin landed on the Moon on July 20, 1969.' },
  { id: 'his_2', category: 'History', difficulty: 'Easy', text: 'Who was the first Emperor of Rome?', options: ['Julius Caesar', 'Augustus', 'Nero', 'Trajan'], correctOptionIndex: 1, explanation: 'Augustus (Octavian) became the first Roman Emperor in 27 BC.' },
  { id: 'his_3', category: 'History', difficulty: 'Medium', text: 'Which ancient civilization built Machu Picchu?', options: ['Maya', 'Aztec', 'Inca', 'Olmec'], correctOptionIndex: 2, explanation: 'Machu Picchu was built by the Inca Empire in the 15th century.' },
  { id: 'his_4', category: 'History', difficulty: 'Medium', text: 'The Magna Carta was signed in 1215 in which country?', options: ['France', 'England', 'Spain', 'Germany'], correctOptionIndex: 1, explanation: 'King John of England sealed the Magna Carta at Runnymede in 1215.' },
  { id: 'his_5', category: 'History', difficulty: 'Hard', text: 'Which empire was ruled by Mansa Musa in the 14th century?', options: ['Songhai', 'Mali', 'Ghana', 'Axum'], correctOptionIndex: 1, explanation: 'Mansa Musa ruled the Mali Empire and is famed for his 1324 pilgrimage.' },
  { id: 'his_6', category: 'History', difficulty: 'Easy', text: 'Which wall fell in November 1989?', options: ['Hadrian’s Wall', 'Great Wall', 'Berlin Wall', 'Western Wall'], correctOptionIndex: 2, explanation: 'The Berlin Wall fell on November 9, 1989.' },
  { id: 'his_7', category: 'History', difficulty: 'Medium', text: 'Who invented the movable-type printing press in Europe around 1440?', options: ['Johannes Gutenberg', 'Galileo Galilei', 'Leonardo da Vinci', 'Isaac Newton'], correctOptionIndex: 0, explanation: 'Johannes Gutenberg introduced mechanical movable-type printing to Europe.' },
  { id: 'his_8', category: 'History', difficulty: 'Medium', text: 'Which ship sank on its maiden voyage in April 1912?', options: ['Lusitania', 'Britannic', 'Titanic', 'Olympic'], correctOptionIndex: 2, explanation: 'RMS Titanic sank in the North Atlantic on April 15, 1912.' },
  { id: 'his_9', category: 'History', difficulty: 'Hard', text: 'What was the name of the first artificial Earth satellite launched in 1957?', options: ['Explorer 1', 'Vostok 1', 'Sputnik 1', 'Luna 1'], correctOptionIndex: 2, explanation: 'The Soviet Union launched Sputnik 1 on October 4, 1957.' },
  { id: 'his_10', category: 'History', difficulty: 'Easy', text: 'Which Renaissance artist painted the ceiling of the Sistine Chapel?', options: ['Raphael', 'Donatello', 'Michelangelo', 'Botticelli'], correctOptionIndex: 2, explanation: 'Michelangelo painted the Sistine Chapel ceiling between 1508 and 1512.' },

  // Tech & Gaming (10)
  { id: 'tec_1', category: 'Tech & Gaming', difficulty: 'Easy', text: 'What does "HTTP" stand for?', options: ['HyperText Transfer Protocol', 'High Transmission Text Process', 'Hyperlink Transport Terminal Protocol', 'Host Transfer Type Protocol'], correctOptionIndex: 0, explanation: 'HTTP stands for HyperText Transfer Protocol, the foundation of web data exchange.' },
  { id: 'tec_2', category: 'Tech & Gaming', difficulty: 'Easy', text: 'Which company developed the video game "Minecraft"?', options: ['Valve', 'Mojang', 'Epic Games', 'Blizzard'], correctOptionIndex: 1, explanation: 'Mojang Studios originally created and released Minecraft in 2009.' },
  { id: 'tec_3', category: 'Tech & Gaming', difficulty: 'Medium', text: 'In computing, how many bits make one byte?', options: ['4', '8', '16', '32'], correctOptionIndex: 1, explanation: 'One byte consists of 8 bits.' },
  { id: 'tec_4', category: 'Tech & Gaming', difficulty: 'Medium', text: 'Which programming language was created by Brendan Eich in 10 days in 1995?', options: ['Python', 'Java', 'JavaScript', 'Ruby'], correctOptionIndex: 2, explanation: 'JavaScript was created by Brendan Eich at Netscape in 1995.' },
  { id: 'tec_5', category: 'Tech & Gaming', difficulty: 'Medium', text: 'What is the name of the main protagonist in "The Legend of Zelda" series?', options: ['Zelda', 'Ganon', 'Link', 'Epona'], correctOptionIndex: 2, explanation: 'Link is the playable hero; Zelda is the princess.' },
  { id: 'tec_6', category: 'Tech & Gaming', difficulty: 'Hard', text: 'Which data structure operates on a LIFO (Last In, First Out) principle?', options: ['Queue', 'Stack', 'Heap', 'Trie'], correctOptionIndex: 1, explanation: 'A stack pushes and pops elements from the top (LIFO).' },
  { id: 'tec_7', category: 'Tech & Gaming', difficulty: 'Easy', text: 'What key combination is commonly used to copy selected text on Windows?', options: ['Ctrl + V', 'Ctrl + X', 'Ctrl + C', 'Ctrl + Z'], correctOptionIndex: 2, explanation: 'Ctrl + C copies the selected item to the clipboard.' },
  { id: 'tec_8', category: 'Tech & Gaming', difficulty: 'Medium', text: 'Which Nintendo console introduced the Wii Remote motion controller?', options: ['GameCube', 'Wii', 'Wii U', 'Switch'], correctOptionIndex: 1, explanation: 'The Nintendo Wii launched in 2006 with motion-sensing Wii Remotes.' },
  { id: 'tec_9', category: 'Tech & Gaming', difficulty: 'Hard', text: 'What is the default port number for HTTPS traffic?', options: ['80', '22', '443', '8080'], correctOptionIndex: 2, explanation: 'HTTPS uses TCP port 443 by default.' },
  { id: 'tec_10', category: 'Tech & Gaming', difficulty: 'Easy', text: 'Which classic 1980 arcade game features a yellow circle eating pellets in a maze?', options: ['Galaga', 'Pac-Man', 'Donkey Kong', 'Frogger'], correctOptionIndex: 1, explanation: 'Namco released Pac-Man in 1980.' },

  // Pop Culture (10)
  { id: 'pop_1', category: 'Pop Culture', difficulty: 'Easy', text: 'Which animated studio created "Toy Story" and "Finding Nemo"?', options: ['DreamWorks', 'Pixar', 'Illumination', 'Studio Ghibli'], correctOptionIndex: 1, explanation: 'Pixar Animation Studios produced both Toy Story (1995) and Finding Nemo (2003).' },
  { id: 'pop_2', category: 'Pop Culture', difficulty: 'Easy', text: 'In "The Matrix", what color pill does Neo take?', options: ['Blue', 'Green', 'Red', 'Yellow'], correctOptionIndex: 2, explanation: 'Neo takes the red pill to learn the truth about the Matrix.' },
  { id: 'pop_3', category: 'Pop Culture', difficulty: 'Medium', text: 'Who composed the iconic film score for "Star Wars" and "Jurassic Park"?', options: ['Hans Zimmer', 'John Williams', 'Howard Shore', 'Danny Elfman'], correctOptionIndex: 1, explanation: 'John Williams composed both legendary scores.' },
  { id: 'pop_4', category: 'Pop Culture', difficulty: 'Medium', text: 'Which fictional metal is Captain America’s shield made of?', options: ['Adamantium', 'Vibranium', 'Beskar', 'Mithril'], correctOptionIndex: 1, explanation: 'In the MCU, Captain America’s shield is made of Wakandan Vibranium.' },
  { id: 'pop_5', category: 'Pop Culture', difficulty: 'Hard', text: 'Which 2019 South Korean film became the first non-English movie to win Best Picture at the Oscars?', options: ['Oldboy', 'Minari', 'Parasite', 'Train to Busan'], correctOptionIndex: 2, explanation: 'Bong Joon-ho’s "Parasite" won Best Picture at the 92nd Academy Awards.' },
  { id: 'pop_6', category: 'Pop Culture', difficulty: 'Easy', text: 'What is the name of the coffee shop in the TV show "Friends"?', options: ['Central Perk', 'Monk’s Café', 'Luke’s Diner', 'MacLaren’s'], correctOptionIndex: 0, explanation: 'The gang frequently hangs out at Central Perk.' },
  { id: 'pop_7', category: 'Pop Culture', difficulty: 'Medium', text: 'Which artist released the hit album "1989"?', options: ['Katy Perry', 'Taylor Swift', 'Adele', 'Ariana Grande'], correctOptionIndex: 1, explanation: 'Taylor Swift released "1989" in October 2014.' },
  { id: 'pop_8', category: 'Pop Culture', difficulty: 'Medium', text: 'In "Harry Potter", what position does Harry play on the Gryffindor Quidditch team?', options: ['Keeper', 'Beater', 'Chaser', 'Seeker'], correctOptionIndex: 3, explanation: 'Harry plays as the Seeker, tasked with catching the Golden Snitch.' },
  { id: 'pop_9', category: 'Pop Culture', difficulty: 'Hard', text: 'What is the name of the fictional town where "Stranger Things" is set?', options: ['Derry', 'Hawkins', 'Castle Rock', 'Twin Peaks'], correctOptionIndex: 1, explanation: 'Stranger Things takes place in Hawkins, Indiana.' },
  { id: 'pop_10', category: 'Pop Culture', difficulty: 'Easy', text: 'Which superhero is known as the "Caped Crusader"?', options: ['Superman', 'Spider-Man', 'Batman', 'Flash'], correctOptionIndex: 2, explanation: 'Batman is widely nicknamed the Caped Crusader.' },

  // Sports (10)
  { id: 'spt_1', category: 'Sports', difficulty: 'Easy', text: 'How many players are on a standard soccer (football) team on the field?', options: ['9', '10', '11', '12'], correctOptionIndex: 2, explanation: 'Each soccer team fields 11 players, including the goalkeeper.' },
  { id: 'spt_2', category: 'Sports', difficulty: 'Easy', text: 'In basketball, how many points is a shot made from beyond the arc worth?', options: ['2', '3', '4', '1'], correctOptionIndex: 1, explanation: 'A field goal from behind the three-point line scores 3 points.' },
  { id: 'spt_3', category: 'Sports', difficulty: 'Medium', text: 'Which country has won the most FIFA Men’s World Cup titles?', options: ['Germany', 'Argentina', 'Italy', 'Brazil'], correctOptionIndex: 3, explanation: 'Brazil has won the FIFA World Cup 5 times.' },
  { id: 'spt_4', category: 'Sports', difficulty: 'Medium', text: 'In tennis, what is a score of zero called?', options: ['Nil', 'Love', 'Blank', 'Duck'], correctOptionIndex: 1, explanation: 'A score of zero in tennis is called "love".' },
  { id: 'spt_5', category: 'Sports', difficulty: 'Hard', text: 'How long is an Olympic-size swimming pool?', options: ['25 meters', '50 meters', '75 meters', '100 meters'], correctOptionIndex: 1, explanation: 'An Olympic swimming pool is 50 meters long.' },
  { id: 'spt_6', category: 'Sports', difficulty: 'Easy', text: 'Which sport uses a shuttlecock?', options: ['Squash', 'Tennis', 'Badminton', 'Table Tennis'], correctOptionIndex: 2, explanation: 'Badminton players hit a feathered or synthetic shuttlecock over a net.' },
  { id: 'spt_7', category: 'Sports', difficulty: 'Medium', text: 'In baseball, how many strikes result in a strikeout?', options: ['2', '3', '4', '5'], correctOptionIndex: 1, explanation: 'Three strikes constitute a strikeout.' },
  { id: 'spt_8', category: 'Sports', difficulty: 'Hard', text: 'Which Grand Slam tennis tournament is played on grass courts?', options: ['French Open', 'US Open', 'Wimbledon', 'Australian Open'], correctOptionIndex: 2, explanation: 'Wimbledon is the only Grand Slam played on grass.' },
  { id: 'spt_9', category: 'Sports', difficulty: 'Medium', text: 'How many rings appear on the Olympic flag?', options: ['4', '5', '6', '7'], correctOptionIndex: 1, explanation: 'The Olympic flag features 5 interlocking rings.' },
  { id: 'spt_10', category: 'Sports', difficulty: 'Easy', text: 'What is the maximum break possible in a standard frame of snooker (without fouls)?', options: ['120', '147', '155', '180'], correctOptionIndex: 1, explanation: 'A maximum break of 147 is achieved by potting 15 reds with 15 blacks and all colors.' },
];

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickVotingCategories() {
  return shuffle(CATEGORIES).slice(0, 3);
}

function selectQuestionsForMatch(winningCategory, totalRounds = 10) {
  const primary = shuffle(QUESTION_BANK.filter(q => q.category === winningCategory));
  const secondary = shuffle(QUESTION_BANK.filter(q => q.category !== winningCategory));
  return [...primary, ...secondary].slice(0, totalRounds);
}

module.exports = {
  QUESTION_BANK,
  pickVotingCategories,
  selectQuestionsForMatch,
};
