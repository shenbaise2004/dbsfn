-- =========================
-- 测试数据插入脚本
-- 用于验证前后端交互是否正常
-- =========================

USE hospital_test;

-- 1. 插入一个新的测试患者（容易识别的名字）
INSERT INTO patient (patient_no, patient_name, gender, birth_date, phone, address, blood_type, allergy_history)
VALUES 
  ('TEST_20260102_001', '测试患者张三', 'M', '1990-05-15', '13800138001', '北京市朝阳区测试路123号', 'A', '青霉素过敏'),
  ('TEST_20260102_002', '测试患者李四', 'F', '1985-08-20', '13800138002', '上海市浦东新区测试街456号', 'B', NULL),
  ('TEST_20260102_003', '测试患者王五', 'M', '2000-01-01', '13800138003', '广州市天河区测试大道789号', 'O', '海鲜过敏');

-- 2. 插入一个新的测试员工
INSERT INTO staff (staff_no, staff_name, gender, phone, email, title, hire_date)
VALUES 
  ('TEST_DOC_001', '测试医生刘一', 'M', '13900139001', 'liuyi@test.hospital.com', '主任医师', '2020-01-15'),
  ('TEST_NURSE_001', '测试护士陈二', 'F', '13900139002', 'chener@test.hospital.com', '护士长', '2018-06-01');

-- 3. 为测试员工关联科室（假设科室ID=1存在，如内科）
-- 先查看现有科室
-- SELECT * FROM department LIMIT 5;

-- 关联到第一个科室
INSERT INTO staff_department (staff_id, department_id, is_primary)
SELECT s.staff_id, 1, 1
FROM staff s
WHERE s.staff_no IN ('TEST_DOC_001', 'TEST_NURSE_001')
  AND NOT EXISTS (
    SELECT 1 FROM staff_department sd WHERE sd.staff_id = s.staff_id AND sd.department_id = 1
  );

-- 4. 为测试患者创建用户账号
INSERT INTO user_account (username, password_hash, patient_id)
SELECT 
  CONCAT('test_patient_', p.patient_id),
  'test_hash_placeholder',
  p.patient_id
FROM patient p
WHERE p.patient_no LIKE 'TEST_20260102_%'
  AND NOT EXISTS (
    SELECT 1 FROM user_account ua WHERE ua.patient_id = p.patient_id
  );

-- 5. 为测试员工创建用户账号
INSERT INTO user_account (username, password_hash, staff_id)
SELECT 
  CONCAT('test_staff_', s.staff_id),
  'test_hash_placeholder',
  s.staff_id
FROM staff s
WHERE s.staff_no LIKE 'TEST_%'
  AND NOT EXISTS (
    SELECT 1 FROM user_account ua WHERE ua.staff_id = s.staff_id
  );

-- 6. 查询验证插入的数据
SELECT '=== 新插入的测试患者 ===' AS info;
SELECT patient_id, patient_no, patient_name, gender, phone, blood_type 
FROM patient 
WHERE patient_no LIKE 'TEST_20260102_%';

SELECT '=== 新插入的测试员工 ===' AS info;
SELECT staff_id, staff_no, staff_name, title, phone 
FROM staff 
WHERE staff_no LIKE 'TEST_%';

SELECT '=== 新创建的用户账号 ===' AS info;
SELECT user_account_id, username, staff_id, patient_id, is_active 
FROM user_account 
WHERE username LIKE 'test_%';

SELECT '=== 测试数据插入完成! ===' AS result;
