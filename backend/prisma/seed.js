import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Start seeding database...');

  if (process.env.NODE_ENV === 'production' || !['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL).hostname)
      || await prisma.user.count() || await prisma.event.count()) {
    throw new Error('Demo seeding requires an empty local development database');
  }

  // 2. Create Users
  const hashedPassword = await bcrypt.hash('password123', 10);

  const organizer = await prisma.user.create({
    data: {
      name: 'Sarah (Organizer)',
      email: 'organizer@tickrflow.com',
      password: hashedPassword,
      role: 'ORGANIZER'
    }
  });

  const attendee = await prisma.user.create({
    data: {
      name: 'Guest',
      email: 'attendee@tickrflow.com',
      password: hashedPassword,
      role: 'ATTENDEE'
    }
  });

  console.log('👥 Created Users:');
  console.log(`   - Organizer: ${organizer.email} (password123)`);
  console.log(`   - Attendee: ${attendee.email} (password123)`);

  // 3. Create Event 1: Coldplay Live in Mumbai
  const coldplayDate = new Date();
  coldplayDate.setDate(coldplayDate.getDate() + 30); // 30 days from now

  const event1 = await prisma.event.create({
    data: {
      organizerId: organizer.id,
      title: 'Coldplay Live: Music of the Spheres',
      description: 'Experience Coldplay live in Mumbai. An evening filled with lights, color, and stellar performances.',
      date: coldplayDate,
      location: 'D.Y. Patil Stadium, Mumbai',
      totalSeats: 40
    }
  });

  // Generate seats for Event 1: 5 rows (A-E) x 8 columns = 40 seats
  const rowsEvent1 = ['A', 'B', 'C', 'D', 'E'];
  const colsEvent1 = 8;
  const seatsEvent1 = [];

  for (const row of rowsEvent1) {
    let category = 'General';
    let price = 800;

    if (row === 'A' || row === 'B') {
      category = 'VIP';
      price = 1500;
    } else if (row === 'E') {
      category = 'Balcony';
      price = 500;
    }

    for (let col = 1; col <= colsEvent1; col++) {
      seatsEvent1.push({
        eventId: event1.id,
        row,
        number: col,
        category,
        price,
        status: 'AVAILABLE'
      });
    }
  }

  await prisma.seat.createMany({ data: seatsEvent1 });
  console.log(`🎤 Created Event: "${event1.title}" with 40 seats.`);

  // 4. Create Event 2: Boiler Room Techno Night
  const technoDate = new Date();
  technoDate.setDate(technoDate.getDate() + 15); // 15 days from now

  const event2 = await prisma.event.create({
    data: {
      organizerId: organizer.id,
      title: 'Boiler Room: Techno Syndicate',
      description: 'An underground warehouse techno session featuring international underground producers and DJs.',
      date: technoDate,
      location: 'The Warehouse Project, Bangalore',
      totalSeats: 18
    }
  });

  // Generate seats for Event 2: 3 rows (A-C) x 6 columns = 18 seats
  const rowsEvent2 = ['A', 'B', 'C'];
  const colsEvent2 = 6;
  const seatsEvent2 = [];

  for (const row of rowsEvent2) {
    let category = 'General';
    let price = 600;

    if (row === 'A') {
      category = 'VIP';
      price = 1200;
    }

    for (let col = 1; col <= colsEvent2; col++) {
      seatsEvent2.push({
        eventId: event2.id,
        row,
        number: col,
        category,
        price,
        status: 'AVAILABLE'
      });
    }
  }

  await prisma.seat.createMany({ data: seatsEvent2 });
  console.log(`🎧 Created Event: "${event2.title}" with 18 seats.`);

  // 5. Create Event 3: Dua Lipa Tour
  const duaDate = new Date();
  duaDate.setDate(duaDate.getDate() + 45);

  const event3 = await prisma.event.create({
    data: {
      organizerId: organizer.id,
      title: 'Dua Lipa: Radical Optimism Tour',
      description: 'Global pop phenomenon Dua Lipa brings her electrifying arena tour with full stage production and live band.',
      date: duaDate,
      location: 'Jawaharlal Nehru Stadium, Delhi NCR',
      totalSeats: 36
    }
  });

  const seatsEvent3 = [];
  for (const row of ['A', 'B', 'C', 'D']) {
    const isVip = row === 'A' || row === 'B';
    for (let col = 1; col <= 9; col++) {
      seatsEvent3.push({
        eventId: event3.id,
        row,
        number: col,
        category: isVip ? 'VIP' : 'General',
        price: isVip ? 1800 : 900,
        status: 'AVAILABLE'
      });
    }
  }
  await prisma.seat.createMany({ data: seatsEvent3 });
  console.log(`💃 Created Event: "${event3.title}" with 36 seats.`);

  // 6. Create Event 4: Arijit Singh Live
  const arijitDate = new Date();
  arijitDate.setDate(arijitDate.getDate() + 60);

  const event4 = await prisma.event.create({
    data: {
      organizerId: organizer.id,
      title: 'Arijit Singh: Symphony of Souls Live',
      description: 'A mesmerizing 3-hour orchestral concert featuring Arijit Singh accompanied by a 40-piece grand orchestra.',
      date: arijitDate,
      location: 'Gachibowli Outdoor Stadium, Hyderabad',
      totalSeats: 40
    }
  });

  const seatsEvent4 = [];
  for (const row of ['A', 'B', 'C', 'D', 'E']) {
    const cat = row === 'A' ? 'VIP' : (row === 'E' ? 'Balcony' : 'General');
    const price = cat === 'VIP' ? 2000 : (cat === 'Balcony' ? 600 : 1000);
    for (let col = 1; col <= 8; col++) {
      seatsEvent4.push({
        eventId: event4.id,
        row,
        number: col,
        category: cat,
        price,
        status: 'AVAILABLE'
      });
    }
  }
  await prisma.seat.createMany({ data: seatsEvent4 });
  console.log(`🎻 Created Event: "${event4.title}" with 40 seats.`);

  // 7. Create Event 5: Sunburn Goa
  const sunburnDate = new Date();
  sunburnDate.setDate(sunburnDate.getDate() + 22);

  const event5 = await prisma.event.create({
    data: {
      organizerId: organizer.id,
      title: 'Sunburn Electronic Arena: Goa',
      description: "Asia's largest dance music festival featuring world top DJs, cutting-edge visual laser stages, and seaside vibes.",
      date: sunburnDate,
      location: 'Vagator Beach Arena, Goa',
      totalSeats: 30
    }
  });

  const seatsEvent5 = [];
  for (const row of ['A', 'B', 'C', 'D', 'E']) {
    const isVip = row === 'A' || row === 'B';
    for (let col = 1; col <= 6; col++) {
      seatsEvent5.push({
        eventId: event5.id,
        row,
        number: col,
        category: isVip ? 'VIP' : 'General',
        price: isVip ? 2500 : 1200,
        status: 'AVAILABLE'
      });
    }
  }
  await prisma.seat.createMany({ data: seatsEvent5 });
  console.log(`🔥 Created Event: "${event5.title}" with 30 seats.`);

  console.log('✅ Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
