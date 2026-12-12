// Keep the existing sample IDs and booking references intact.
const summaries:Record<string,string>={
  'Midnight Echoes · Demo':'Indie rock under the stars at Skyline Theatre.',
  'The Punchline Club · Demo':'A night of stand-up in the intimate setting of Studio Nine.',
  'Monsoon Jazz Sessions · Demo':'An acoustic set for piano, bass and brass.',
  'Neon Circuit Festival · Demo':'Electronic music on the festival stage at Prism Arena.'
};

export function cleanEvent<T extends {title:string;description?:string}>(event:T):T {
  const description=summaries[event.title];
  if(typeof description!=='string') return event;
  return {...event,title:event.title.replace(' · Demo',''),description};
}
