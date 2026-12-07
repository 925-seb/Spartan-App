/**
 * Directory listings and fake demo students used by the seed script and the demo account.
 * Listings come from the team's SJSU resource overview and the student survey.
 * Entries marked "Confirm location" need a building and room from the Directory Administrator.
 */
export interface SeedResource { name: string; url: string; category: string; location: string; description: string; tags: string[] }

const C = "Confirm location";
export const SAMPLE_RESOURCES: SeedResource[] = [
  // Academic Resources
  { name: "Dr. Martin Luther King, Jr. Library", url: "https://library.sjsu.edu/", category: "Academic Resources", location: "Dr. Martin Luther King, Jr. Library", description: "Books, journals and study spaces for SJSU students.", tags: ["study-groups", "research"] },
  { name: "Tutoring Services", url: "https://www.sjsu.edu/tutoring/", category: "Academic Resources", location: C, description: "Tutoring in many subjects to help students succeed academically. Study resources: https://www.sjsu.edu/tutoring/resources/index.php", tags: ["study-groups", "computer-science", "engineering", "biology", "business"] },
  { name: "Counseling Services", url: "https://www.sjsu.edu/wellness/access-services/counseling/index.php", category: "Academic Resources", location: "Student Wellness Center", description: "Mental health support and counseling for students who need it.", tags: ["first-gen", "transfer-community", "commuter-life"] },
  // Student Services
  { name: "Student Health Center", url: "https://www.sjsu.edu/wellness/access-services/make-an-appointment.php", category: "Student Services", location: "Student Wellness Center", description: "Medical services, including health screenings and vaccinations. The link opens appointment booking.", tags: ["nursing-health", "fitness"] },
  { name: "Career Center", url: "https://careercenter.sjsu.edu/", category: "Student Services", location: C, description: "Job placement, internships and career counseling.", tags: ["career-internships", "business", "engineering", "computer-science"] },
  { name: "Financial Aid Office", url: "https://www.sjsu.edu/faso/", category: "Student Services", location: C, description: "Guidance on scholarships, grants and loans, including FAFSA questions. Contact page: https://www.sjsu.edu/faso/about/contact-us.php", tags: ["first-gen", "transfer-community", "commuter-life"] },
  { name: "Educational Opportunity Program (EOP)", url: "https://www.sjsu.edu/eop/", category: "Student Services", location: C, description: "Advising and support, including help navigating financial aid. Raised in the team survey.", tags: ["first-gen", "transfer-community"] },
  { name: "SJSU Cares (basic needs and food support)", url: "https://www.sjsu.edu/sjsucares/index.php", category: "Student Services", location: C, description: "Basic-needs support, including food assistance. Students mentioned the food pantry in the team survey.", tags: ["commuter-life", "first-gen", "cooking"] },
  { name: "Study Abroad Office", url: "https://www2.sjsu.edu/socsci-ssc/student-resources/study-abroad.php", category: "Student Services", location: C, description: "Help planning a semester or year abroad, from the Social Sciences Success Center's study abroad guide. Survey respondents found these steps hard to navigate alone.", tags: ["study-abroad"] },
  { name: "Transit pass (Clipper card)", url: "https://www.sjsu.edu/as/departments/transportation-solutions/index.php", category: "Student Services", location: "Student Union (confirm)", description: "Associated Students Transportation Solutions: student transit pass (Clipper) and commuter options. Raised in the team survey.", tags: ["commuter-life"] },
  { name: "Associated Students student resources", url: "https://sjsu.edu/as/resources/student-resources.php", category: "Student Services", location: C, description: "Associated Students' list of programs and services for students.", tags: ["commuter-life", "campus-events", "first-gen", "transfer-community"] },
  // Campus Facilities
  { name: "Dining Options", url: "https://dineoncampus.com/sjsu", category: "Campus Facilities", location: "Dining halls and cafes across campus", description: "Dining halls and cafes for meals between classes.", tags: ["cooking", "campus-events", "commuter-life"] },
  { name: "Spartan Recreation and Aquatic Center", url: "https://spartanrecreation.com/", category: "Campus Facilities", location: "Spartan Recreation and Aquatic Center", description: "Fitness, sports and wellness facilities.", tags: ["fitness", "intramural-sports", "kinesiology"] },
  { name: "Student Union", url: "https://www.sjsu.edu/studentunion/student-union/index.php", category: "Campus Facilities", location: "Student Union", description: "A hub for student activities, events and services.", tags: ["campus-events", "cultural-clubs", "gaming", "commuter-life"] },
  // Clubs & Organizations
  { name: "Student organizations directory", url: "https://www.sjsu.edu/getinvolved/student-orgs/index.php", category: "Clubs & Organizations", location: "Student Union (confirm)", description: "Find registered clubs by interest, from outdoor and cultural clubs to faith-based and gaming groups. Survey respondents asked for club information in one place.", tags: ["hiking-outdoors", "cultural-clubs", "faith-spirituality", "gaming", "music", "anime-comics", "photography", "entrepreneurship", "volunteering"] },
  // Navigational Tools
  { name: "Campus Map", url: "https://www.sjsu.edu/studentunion/services-resources/maps-directories.php", category: "Navigational Tools", location: "Online", description: "Maps of academic buildings, parking and services. Printable campus map (PDF, 2022 edition): https://www.sjsu.edu/enrollmentmanagement/docs/spring-2023/Campus-Map-060922.pdf", tags: ["commuter-life", "transfer-community", "undecided"] },
  { name: "Building Directories", url: "https://www.sjsu.edu/studentunion/student-union/building-directory.php", category: "Navigational Tools", location: "Online", description: "Lists of departments and offices to help find specific locations, starting with the Student Union building directory.", tags: ["undecided", "transfer-community"] },
];

/** Fake verified students so Discover Peers has results in local runs and the demo. */
export const DEMO_STUDENTS: { email: string; name: string; interests: string[]; major: string; type: "freshman" | "transfer" }[] = [
  { email: "demo.alex@spartanapp.test", name: "Alex", interests: ["computer-science", "gaming", "fitness"], major: "Computer Science", type: "freshman" },
  { email: "demo.bri@spartanapp.test", name: "Bri", interests: ["computer-science", "gaming", "anime-comics"], major: "Software Engineering", type: "transfer" },
  { email: "demo.chris@spartanapp.test", name: "Chris", interests: ["business", "entrepreneurship", "fitness"], major: "Business", type: "freshman" },
  { email: "demo.dana@spartanapp.test", name: "Dana", interests: ["biology", "hiking-outdoors", "volunteering"], major: "Biology", type: "transfer" },
  { email: "demo.eli@spartanapp.test", name: "Eli", interests: ["gaming", "music", "transfer-community"], major: "Music", type: "transfer" },
];
