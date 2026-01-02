-- =========================
-- 2.1) 患者自助视图
-- 说明：使用 SQL SECURITY DEFINER 做行级过滤
-- 演示模式下返回第一个患者作为默认
-- =========================

CREATE OR REPLACE SQL SECURITY DEFINER VIEW v_current_patient
AS
SELECT
  p.patient_id,
  p.patient_no,
  p.patient_name,
  p.gender,
  p.birth_date,
  p.phone,
  p.address,
  p.blood_type,
  p.allergy_history
FROM user_account ua
JOIN patient p ON p.patient_id = ua.patient_id
WHERE ua.is_active = 1
  AND (
    ua.username = SUBSTRING_INDEX(USER(), '@', 1)
    OR (
      NOT EXISTS (
        SELECT 1 FROM user_account ua2
        WHERE ua2.is_active = 1
          AND ua2.patient_id IS NOT NULL
          AND ua2.username = SUBSTRING_INDEX(USER(), '@', 1)
      )
      AND ua.user_account_id = (
        SELECT MIN(ua3.user_account_id)
        FROM user_account ua3
        WHERE ua3.is_active = 1 AND ua3.patient_id IS NOT NULL
      )
    )
  );

CREATE OR REPLACE SQL SECURITY DEFINER VIEW v_patient_my_encounters
AS
SELECT es.*
FROM v_encounter_summary es
JOIN v_current_patient cp ON cp.patient_id = es.patient_id;

CREATE OR REPLACE SQL SECURITY DEFINER VIEW v_patient_my_prescriptions
AS
SELECT pd.*
FROM v_prescription_detail pd
JOIN encounter e ON e.encounter_id = pd.encounter_id
JOIN v_current_patient cp ON cp.patient_id = e.patient_id;

CREATE OR REPLACE SQL SECURITY DEFINER VIEW v_patient_my_lab_results
AS
SELECT lrd.*
FROM v_lab_result_detail lrd
JOIN encounter e ON e.encounter_id = lrd.encounter_id
JOIN v_current_patient cp ON cp.patient_id = e.patient_id;
