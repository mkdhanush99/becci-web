// Dev only: creates member 9876500013 (registered, no roles) for e2e-dashboard.cjs. Run with .env loaded.
const { PrismaClient } = require('@prisma/client');
if (process.env.APP_ENV === 'production') throw new Error('Refusing to seed test data in production');
const db = new PrismaClient();
const data = JSON.stringify({ reg: { firstName: 'Priya', state: 'Telangana' }, bdp: { roles: [] } });
db.member.upsert({ where: { mobile: '9876500013' }, update: { data },
  create: { mobile: '9876500013', email: 'priya@example.in', name: 'Priya Rao', dob: '2004-01-01', type: 'INDIVIDUAL', memberType: 'INDIVIDUAL', status: 'SUBMITTED', tempNo: 391, submittedAt: new Date(), data } })
  .then(() => console.log('seeded 9876500013')).finally(() => db.$disconnect());
