-- Seed only official CBIT directory names. This migration is safe to rerun and
-- never replaces a record an administrator has already created or edited.
insert into institutions(id, slug, name, email_domain)
values ('a42ef735-74b7-4cc4-8a50-c3e09d8d2c71', 'cbit', 'Chaitanya Bharathi Institute of Technology', null)
on conflict (slug) do nothing;

insert into clubs(id, institution_id, name, description, category, featured)
select md5('club-connect/cbit/' || club.name)::uuid,
       institution.id,
       club.name,
       club.description,
       club.category,
       club.featured
from (values
    ('Chaitanya Sudhee', 'Cultural', 'Named in CBIT’s official Students’ Clubs directory.', true, 'umbrella'),
    ('Chaitanya Saahithi', 'Literature', 'Named in CBIT’s official Students’ Clubs directory.', true, 'umbrella'),
    ('Chaitanya Samskruthi', 'Cultural', 'Named in CBIT’s official Students’ Clubs directory.', true, 'umbrella'),
    ('Chaitanya Kreeda', 'Sports', 'Named in CBIT’s official Students’ Clubs directory.', true, 'umbrella'),
    ('Chaitanya Seva', 'Social service', 'Named in CBIT’s official Students’ Clubs directory.', true, 'umbrella'),
    ('Chaitanya Chaaya', 'Cultural', 'Named in CBIT’s official Students’ Clubs directory.', true, 'umbrella'),
    ('Chaitanya Smriti', 'Cultural', 'Named in CBIT’s official Students’ Clubs directory.', true, 'umbrella'),

    ('Chaitanya Lasya (UDC)', 'Cultural', 'Listed by CBIT under Part A: Extra-curricular Activities.', false, 'extra'),
    ('Chaitanya Geethi (Singing Club)', 'Cultural', 'Listed by CBIT under Part A: Extra-curricular Activities.', false, 'extra'),
    ('Chaitanya Vaadhya (Music Instruments)', 'Cultural', 'Listed by CBIT under Part A: Extra-curricular Activities.', false, 'extra'),
    ('Chaitanya Chaya — Film', 'Cultural', 'Listed by CBIT under Part A: Extra-curricular Activities.', false, 'extra'),
    ('Chaitanya Chaya — Photography', 'Cultural', 'Listed by CBIT under Part A: Extra-curricular Activities.', false, 'extra'),
    ('Chaitanya Chaya — Drama', 'Cultural', 'Listed by CBIT under Part A: Extra-curricular Activities.', false, 'extra'),
    ('Chaitanya Srujana (Painting and Crafts)', 'Cultural', 'Listed by CBIT under Part A: Extra-curricular Activities.', false, 'extra'),
    ('Chaitanya Sahithi — Geervana Bharathi', 'Literature', 'Listed by CBIT under Part A: Extra-curricular Activities.', false, 'extra'),
    ('Chaitanya Sahithi — Communicando', 'Literature', 'Listed by CBIT under Part A: Extra-curricular Activities.', false, 'extra'),
    ('Chaitanya Sahithi — Toast Masters', 'Literature', 'Listed by CBIT under Part A: Extra-curricular Activities.', false, 'extra'),
    ('Chaitanya Sahithi — Model United Nations (MUN)', 'Literature', 'Listed by CBIT under Part A: Extra-curricular Activities. The source page truncates the MUN expansion; this display name is normalized.', false, 'extra'),
    ('Chaitanya Sahithi — Transcendent', 'Literature', 'Listed by CBIT under Part A: Extra-curricular Activities. The source page has a formatting error in this entry; the group name is normalized.', false, 'extra'),
    ('Chaitanya Kruthi — Writers and Poets Club', 'Literature', 'Listed by CBIT under Part A: Extra-curricular Activities.', false, 'extra'),
    ('NSS', 'Social service', 'Listed by CBIT under Chaitanya Seva in Part A: Extra-curricular Activities.', false, 'extra'),
    ('Chaitanya Spandana (formerly Street Cause CBIT)', 'Social service', 'Listed by CBIT under Chaitanya Seva in Part A: Extra-curricular Activities.', false, 'extra'),
    ('Engineers Without Borders (EWB)', 'Social service', 'Listed by CBIT under Chaitanya Seva in Part A: Extra-curricular Activities.', false, 'extra'),
    ('Technical Seva (Chaitanya Medha)', 'Social service', 'Listed by CBIT under Chaitanya Seva in Part A: Extra-curricular Activities.', false, 'extra'),
    ('Electoral Literacy Club (ELC)', 'Social service', 'Listed by CBIT under Chaitanya Seva in Part A: Extra-curricular Activities.', false, 'extra'),
    ('Chaitanya Reethi (Lifestyle Club)', 'Lifestyle', 'Listed by CBIT under Part A: Extra-curricular Activities.', false, 'extra'),
    ('Parivritha', 'Lifestyle', 'Listed by CBIT under Chaitanya Reethi in Part A: Extra-curricular Activities.', false, 'extra'),
    ('Energy Savers Lab (Chaitanya Oorja)', 'Lifestyle', 'Listed by CBIT under Chaitanya Reethi in Part A: Extra-curricular Activities.', false, 'extra'),
    ('Entrepreneurship Development Cell (EDC) — Chaitanya Teja', 'Lifestyle', 'Listed by CBIT under Chaitanya Reethi in Part A: Extra-curricular Activities.', false, 'extra'),
    ('Wellness Club (Chaitanya Svaasthya)', 'Wellness', 'Listed by CBIT under Chaitanya Reethi in Part A: Extra-curricular Activities.', false, 'extra'),
    ('Women Safety Club (Chaitanya Suraksha)', 'Wellness', 'Listed by CBIT under Chaitanya Reethi in Part A: Extra-curricular Activities.', false, 'extra'),
    ('UHV Club', 'Wellness', 'Listed by CBIT under Chaitanya Reethi in Part A: Extra-curricular Activities.', false, 'extra'),
    ('Sports Club', 'Sports', 'Listed by CBIT under Chaitanya Kreeda in Part A: Extra-curricular Activities.', false, 'extra'),
    ('Yoga Club', 'Sports', 'Listed by CBIT under Chaitanya Kreeda in Part A: Extra-curricular Activities.', false, 'extra'),

    ('Civil Engineering Association', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (Civil).', false, 'technical'),
    ('Indian Concrete Institution', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (Civil); name retained as printed on the source page.', false, 'technical'),
    ('Indian Green Building Council', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (Civil).', false, 'technical'),
    ('MEA', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (Mechanical).', false, 'technical'),
    ('Robotics and Innovation Club (Mechanical/ECE)', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (Mechanical/ECE).', false, 'technical'),
    ('Mechanical Innovation', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (Mechanical).', false, 'technical'),
    ('SAE (Society of Automotive Engineers)', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (Mechanical) and Students’ Chapters.', false, 'technical'),
    ('ASME (American Society of Mechanical Engineers)', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs; the page prints “MECHANICA – ASME” and also names ASME in Students’ Chapters.', false, 'technical'),
    ('ASTRA', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (Mechanical).', false, 'technical'),
    ('IEEE (Institute of Electrical and Electronics Engineers) — EEE', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (EEE) and Students’ Chapters.', false, 'technical'),
    ('IEEE Student Chapter (Institute of Electrical and Electronics Engineers) — ECE', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (ECE) and Students’ Chapters.', false, 'technical'),
    ('IETE Student Forum (ECE)', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (ECE).', false, 'technical'),
    ('IEEE Circuits and Systems Society Student Branch (ECE)', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (ECE).', false, 'technical'),
    ('Makers of India (ECE)', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (ECE).', false, 'technical'),
    ('Makers of India (CSE)', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (CSE).', false, 'technical'),
    ('Google Developer Student Club (CSE)', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (CSE).', false, 'technical'),
    ('Hackiton', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (CSE); name retained as printed on the source page.', false, 'technical'),
    ('COSC (IT/CSE)', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (IT/CSE).', false, 'technical'),
    ('United Coders Club (IT)', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (IT).', false, 'technical'),
    ('IIChE (Indian Institute of Chemical Engineers)', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (Chemical) and Students’ Chapters.', false, 'technical'),
    ('Bioengineering and Biotechnology', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (Biotechnology).', false, 'technical'),
    ('Digital Transactions Competence (MCA)', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (MCA).', false, 'technical'),
    ('Think Club (SMS)', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (SMS).', false, 'technical'),
    ('Ramanujan Maths Club', 'Technical', 'Listed by CBIT under Part B: Co-curricular Technical Clubs (Mathematics).', false, 'technical'),

    ('ISTE (Indian Society for Technical Education) Student Chapter', 'Professional chapter', 'Listed by CBIT in the Students’ Chapters section.', false, 'chapter'),
    ('Indian Institute of Engineers (IIE) Student Chapter', 'Professional chapter', 'Listed by CBIT in the Students’ Chapters section.', false, 'chapter'),
    ('Indian Society of Mechanical Engineers (ISME) Student Chapter', 'Professional chapter', 'Listed by CBIT in the Students’ Chapters section.', false, 'chapter')
) as club(name, category, description, featured, source_section)
join institutions institution on institution.slug = 'cbit'
on conflict (institution_id, name) do nothing;
