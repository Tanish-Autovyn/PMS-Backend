const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const firstNames = [
  'Rajesh', 'Sunil', 'Amit', 'Vikram', 'Deepak', 'Manoj', 'Ravi', 'Sanjay',
  'Ramesh', 'Arun', 'Suresh', 'Kiran', 'Naveen', 'Anand', 'Vijay',
  'Pradeep', 'Mohan', 'Ganesh', 'Rakesh', 'Prakash', 'Dinesh', 'Kalyan',
  'Shankar', 'Girish', 'Harish', 'Nagesh', 'Mahesh', 'Umesh', 'Satish',
  'Vinod', 'Sandip', 'Gopal', 'Kishore', 'Babu', 'Nandkumar',
  'Pankaj', 'Nitin', 'Tushar', 'Sachin', 'Yogesh', 'Jatin', 'Bharat',
  'Lalit', 'Dilip', 'Ashok', 'Mukesh', 'Hitesh', 'Nilesh', 'Paresh', 'Vivek',
  'Sunita', 'Rekha', 'Kavita', 'Priya', 'Meena', 'Asha', 'Gita', 'Sita',
  'Lata', 'Rani', 'Anita', 'Neeta', 'Pushpa', 'Savita', 'Uma',
  'Geeta', 'Sarita', 'Pooja', 'Nisha', 'Kalpana', 'Swati', 'Jyoti',
  'Usha', 'Seema', 'Mamta', 'Renu', 'Rita', 'Komal', 'Sneha', 'Dipti',
  'Aditi', 'Pallavi', 'Shweta', 'Anjali', 'Manisha', 'Rashmi', 'Smita',
  'Suman', 'Poonam', 'Vanita', 'Hema', 'Veena', 'Kamla', 'Durga',
  'Shobha', 'Rohini', 'Padma', 'Lakshmi', 'Sarla', 'Shakuntala', 'Rukmini'
];

const lastNames = [
  'Sharma', 'Verma', 'Patel', 'Singh', 'Kumar', 'Yadav', 'Gupta',
  'Joshi', 'Patil', 'Reddy', 'Rao', 'Nair', 'Pillai', 'Mishra',
  'Tiwari', 'Pandey', 'Dubey', 'Saxena', 'Agarwal', 'Mehta',
  'Shah', 'Desai', 'Kulkarni', 'Bhatt', 'Iyer', 'Menon', 'Das',
  'Ghosh', 'Banerjee', 'Chatterjee', 'Bose', 'Sahu', 'Mahapatra',
  'Mohanty', 'Swamy', 'Hegde', 'Shetty', 'Kamath', 'Naik', 'Gowda'
];

const roles = ['ATTENDANT', 'ATTENDANT', 'ATTENDANT', 'SECURITY', 'SECURITY', 'SUPERVISOR'];

function getRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomPhone() {
  return '9' + Math.floor(100000000 + Math.random() * 900000000).toString();
}

async function seed() {
  console.log('🌱 Seeding workers for all parking zones...');

  // Delete existing workers
  await prisma.workerAttendance.deleteMany({});
  await prisma.worker.deleteMany({});
  console.log('   Cleared existing workers and attendance');

  // Get all zones
  const zones = await prisma.parkingZone.findMany({ select: { id: true, name: true } });
  console.log(`   Found ${zones.length} parking zones`);

  let totalCreated = 0;
  const usedNames = new Set();

  for (const zone of zones) {
    // 5-7 workers per zone
    const workerCount = 5 + Math.floor(Math.random() * 3);
    const workers = [];

    for (let i = 0; i < workerCount; i++) {
      let firstName, lastName, fullName;
      // Ensure unique names
      do {
        firstName = getRandom(firstNames);
        lastName = getRandom(lastNames);
        fullName = `${firstName} ${lastName}`;
      } while (usedNames.has(fullName));
      usedNames.add(fullName);

      const role = i === 0 ? 'SUPERVISOR' : (i <= 2 ? 'SECURITY' : 'ATTENDANT');
      
      workers.push({
        firstName,
        lastName,
        phone: randomPhone(),
        role,
        zoneId: zone.id,
        isActive: Math.random() > 0.1, // 90% active
        joinedAt: new Date(Date.now() - Math.floor(Math.random() * 365 * 24 * 60 * 60 * 1000))
      });
    }

    await prisma.worker.createMany({ data: workers });
    totalCreated += workers.length;
    console.log(`   ✓ ${zone.name}: ${workers.length} workers (1 supervisor, 2 security, ${workers.length - 3} attendants)`);
  }

  console.log(`\n✅ Created ${totalCreated} workers across ${zones.length} zones`);

  // Create attendance for today for active workers
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const activeWorkers = await prisma.worker.findMany({ where: { isActive: true }, select: { id: true } });
  const presentWorkers = activeWorkers.filter(() => Math.random() > 0.3); // 70% present today

  const attendanceData = presentWorkers.map(w => ({
    workerId: w.id,
    date: today,
    shiftStart: new Date(today.getTime() + 8 * 60 * 60 * 1000), // 8 AM
    status: Math.random() > 0.9 ? 'LATE' : 'PRESENT'
  }));

  if (attendanceData.length > 0) {
    await prisma.workerAttendance.createMany({ data: attendanceData });
    console.log(`✅ Created ${attendanceData.length} attendance records for today`);
  }

  await prisma.$disconnect();
}

seed().catch(e => { console.error(e); process.exit(1); });
