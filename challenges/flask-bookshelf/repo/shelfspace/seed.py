"""Demo data for local runs and tests."""

DEMO_BOOKS = [
    ("Introduction to Algorithms", "Thomas H. Cormen", "9780262046305", 2022, ["cse", "algorithms"], 4),
    ("Computer Networks", "Andrew S. Tanenbaum", "9780132126953", 2010, ["cse", "networks"], 3),
    ("Operating System Concepts", "Abraham Silberschatz", "9781119800361", 2021, ["cse", "os"], 3),
    ("Database System Concepts", "Abraham Silberschatz", "9780078022159", 2019, ["cse", "dbms"], 2),
    ("Signals and Systems", "Alan V. Oppenheim", "9780138147570", 1996, ["ece", "dsp"], 2),
    ("Digital Design", "M. Morris Mano", "9780134549897", 2017, ["ece", "digital"], 3),
    ("Higher Engineering Mathematics", "B. S. Grewal", "9788174091956", 2020, ["maths"], 5),
    ("Microelectronic Circuits", "Adel S. Sedra", "9780190853464", 2019, ["ece", "analog"], 2),
    ("Data Structures Using C", "Reema Thareja", "9780198099307", 2014, ["cse", "dsa"], 3),
    ("The C Programming Language", "Brian W. Kernighan", "9780131103627", 1988, ["cse", "c"], 1),
]

DEMO_MEMBERS = [
    ("Meera Iyer", "librarian", "lib-meera-token", "meera.iyer@shelfspace.example"),
    ("Riya Verma", "student", "stu-riya-token", "riya.verma@shelfspace.example"),
    ("Arjun Singh", "student", "stu-arjun-token", "arjun.singh@shelfspace.example"),
    ("Dr. Kavita Sharma", "faculty", "fac-kavita-token", "kavita.sharma@shelfspace.example"),
]


def seed_store(store):
    for title, author, isbn, year, tags, copies in DEMO_BOOKS:
        store.add_book({"title": title, "author": author, "isbn": isbn,
                        "year": year, "tags": tags, "copies": copies})
    for name, role, token, email in DEMO_MEMBERS:
        store.add_member(name, role, token, email)
