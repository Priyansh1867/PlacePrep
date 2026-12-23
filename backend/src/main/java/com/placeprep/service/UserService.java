package com.placeprep.service;

import com.placeprep.model.User;
import com.placeprep.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Service
public class UserService {

    private static final Set<String> SHOWCASE_ROLES = Set.of(
            "student", "teacher", "hod", "management", "tpo", "coordinator", "hr", "director");

    @Autowired
    private Environment environment;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

    @Autowired
    private UserRepository userRepository;

    @Autowired(required = false)
    private com.placeprep.repository.StudentAcademicRecordRepository academicRepository;

    @Transactional
    public Map<String, Object> updateStudentCohorts(List<Map<String, Object>> rows) {
        Map<String, Map<String,Object>> cohorts = new HashMap<>();
        for (Map<String,Object> row : rows) {
            String roll = String.valueOf(row.getOrDefault("rollNumber", "")).trim().toLowerCase();
            String section = String.valueOf(row.getOrDefault("section", "")).trim().toUpperCase();
            int semester = Integer.parseInt(String.valueOf(row.get("currentSemester")));
            if (roll.isBlank() || !section.matches("[A-Z]") || semester < 1 || semester > 8) throw new IllegalArgumentException("Invalid cohort assignment");
            cohorts.put(roll, Map.of("section", section, "semester", semester));
            if (row.get("email") != null) cohorts.put(String.valueOf(row.get("email")).trim().toLowerCase(), cohorts.get(roll));
        }
        int count = 0;
        for (User user : userRepository.findAll()) {
            Map<String,Object> cohort = cohorts.get(String.valueOf(user.getRollNumber()).trim().toLowerCase());
            if (cohort != null && "student".equalsIgnoreCase(user.getRole())) {
                user.setSection((String)cohort.get("section")); user.setCurrentSemester(String.valueOf(cohort.get("semester"))); count++;
            }
        }
        if (academicRepository != null) for (var student : academicRepository.findAll()) {
            Map<String,Object> cohort = cohorts.get(String.valueOf(student.getStudentId()).trim().toLowerCase());
            if (cohort == null) cohort = cohorts.get(String.valueOf(student.getEmail()).trim().toLowerCase());
            if (cohort != null) { student.setSection((String)cohort.get("section")); student.setCurrentSemester((Integer)cohort.get("semester")); }
        }
        return Map.of("success", true, "updatedStudents", count);
    }

    public UserService() {
    }

    public UserService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    static String initialStudentPassword(String name) {
        String first = name.trim().split("\\s+")[0].toLowerCase(java.util.Locale.ROOT);
        return first.substring(0,1).toUpperCase(java.util.Locale.ROOT) + first.substring(1) + "@jecrc";
    }

    @Transactional
    public Map<String,Object> initializeImportedPasswords(List<String> rollNumbers) {
        java.util.Set<String> rolls = rollNumbers.stream().map(value -> value.trim().toLowerCase()).collect(java.util.stream.Collectors.toSet());
        int updated = 0;
        var mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        for (User user : userRepository.findAll()) {
            if (!"student".equalsIgnoreCase(user.getRole()) || !rolls.contains(String.valueOf(user.getRollNumber()).trim().toLowerCase())) continue;
            try {
                Map<String,Object> profile = user.getFullProfileJson() == null ? new HashMap<>() : mapper.readValue(user.getFullProfileJson(), new com.fasterxml.jackson.core.type.TypeReference<Map<String,Object>>() {});
                if (Boolean.TRUE.equals(profile.get("bulkInitialPasswordApplied"))) continue;
                user.setPassword(passwordEncoder.encode(initialStudentPassword(user.getName())));
                profile.put("bulkInitialPasswordApplied", true);
                user.setFullProfileJson(mapper.writeValueAsString(profile)); updated++;
            } catch (java.io.IOException ex) { throw new IllegalArgumentException("Invalid imported student profile"); }
        }
        return Map.of("success", true, "updatedStudents", updated);
    }

    @Transactional
    public void changePassword(String email, String currentPassword, String newPassword) {
        User user = userRepository.findByEmail(email).orElseThrow(() -> new IllegalArgumentException("Account not found"));
        if (currentPassword == null || !(passwordEncoder.matches(currentPassword, user.getPassword()) || currentPassword.equals(user.getPassword())))
            throw new IllegalArgumentException("Current password is incorrect");
        if (newPassword == null || newPassword.length() < 8) throw new IllegalArgumentException("New password must have at least 8 characters");
        user.setPassword(passwordEncoder.encode(newPassword));
        user.setResetPasswordToken(null); user.setResetPasswordExpiry(null);
    }

    @Transactional
    public Map<String, Object> bulkRegisterStudents(List<Map<String, Object>> rows) {
        if (rows == null || rows.isEmpty()) throw new IllegalArgumentException("No student rows provided.");
        java.util.Set<String> emails = new java.util.HashSet<>();
        java.util.Set<String> rolls = new java.util.HashSet<>();
        List<User> existingStudents = userRepository.findAll();
        java.util.Set<String> existingEmails = existingStudents.stream().map(User::getEmail).filter(java.util.Objects::nonNull)
            .map(value -> value.trim().toLowerCase()).collect(java.util.stream.Collectors.toSet());
        java.util.Set<String> existingRolls = existingStudents.stream()
            .map(User::getRollNumber).filter(java.util.Objects::nonNull).map(value -> value.trim().toLowerCase()).collect(java.util.stream.Collectors.toSet());
        List<User> students = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String name = String.valueOf(row.getOrDefault("name", "")).trim();
            String email = String.valueOf(row.getOrDefault("email", "")).trim().toLowerCase();
            String roll = String.valueOf(row.getOrDefault("rollNumber", "")).trim();
            String branch = String.valueOf(row.getOrDefault("branch", "")).trim();
            String batch = String.valueOf(row.getOrDefault("graduationBatch", "")).trim();
            double cgpa;
            try { cgpa = Double.parseDouble(String.valueOf(row.get("cgpa"))); }
            catch (Exception ex) { throw new IllegalArgumentException("Invalid CGPA for " + email); }
            if (name.length() < 2 || !email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+") || roll.isBlank() || branch.isBlank()
                || !batch.matches("202[0-9]|203[0-5]") || !Double.isFinite(cgpa) || cgpa < 0 || cgpa > 10)
                throw new IllegalArgumentException("Invalid required fields for " + email);
            if (!emails.add(email) || !rolls.add(roll.toLowerCase()) || existingRolls.contains(roll.toLowerCase()) || existingEmails.contains(email))
                throw new IllegalArgumentException("Student email or roll number already exists: " + email);
            User user = new User(); user.setName(name); user.setEmail(email); user.setRollNumber(roll);
            user.setBranch(branch); user.setGraduationBatch(batch); user.setCgpa(cgpa);
            user.setSection(String.valueOf(row.getOrDefault("section", "")).trim().toUpperCase());
            user.setCurrentSemester(String.valueOf(row.getOrDefault("currentSemester", 6)));
            user.setPassword(initialStudentPassword(name));
            if (row.get("phone") != null) user.setPhone(String.valueOf(row.get("phone")));
            if (row.get("tenthPercentage") != null) user.setTenthPercentage(Double.valueOf(String.valueOf(row.get("tenthPercentage"))));
            if (row.get("twelfthPercentage") != null) user.setTwelfthPercentage(Double.valueOf(String.valueOf(row.get("twelfthPercentage"))));
            try { user.setFullProfileJson(new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(Map.of("registrationNumber", String.valueOf(row.getOrDefault("registrationNumber", "")), "bulkInitialPasswordApplied", true))); }
            catch (Exception ex) { throw new IllegalArgumentException("Invalid student registration data"); }
            students.add(user);
        }
        // Required fields and duplicates were validated for the whole batch above.
        for (User user : students) {
            user.setPassword(passwordEncoder.encode(user.getPassword()));
            user.setRole("student"); user.setStatus("ACTIVE");
        }
        userRepository.saveAll(students);
        return Map.of("success", true, "importedCount", students.size());
    }

    public User register(User user) {
        if (user.getEmail() == null || user.getEmail().trim().isEmpty()) {
            throw new IllegalArgumentException("Email is required");
        }
        if (user.getPassword() == null || user.getPassword().isBlank()) {
            throw new IllegalArgumentException("Password is required");
        }
        String cleanEmail = user.getEmail().trim().toLowerCase();
        if (userRepository.findByEmail(cleanEmail).isPresent()) {
            throw new IllegalArgumentException("User with email " + cleanEmail + " already exists");
        }
        user.setEmail(cleanEmail);
        user.setPassword(passwordEncoder.encode(user.getPassword()));
        user.setId(null);
        user.setStatus("ACTIVE");
        user.setResetPasswordToken(null);
        user.setResetPasswordExpiry(null);
        String requestedRole = user.getRole();
        user.setRole("student");
        if (isShowcaseRegistrationEnabled() && requestedRole != null && SHOWCASE_ROLES.contains(requestedRole)) {
            user.setRole(requestedRole);
        }
        if (user.getSavedCompanyIds() == null) {
            user.setSavedCompanyIds(new ArrayList<>());
        }
        if (user.getSavedQuestionIds() == null) {
            user.setSavedQuestionIds(new ArrayList<>());
        }
        if (user.getPracticedQuestionIds() == null) {
            user.setPracticedQuestionIds(new ArrayList<>());
        }
        if (user.getRevisionQuestionIds() == null) {
            user.setRevisionQuestionIds(new ArrayList<>());
        }
        return userRepository.save(user);
    }

    private boolean isShowcaseRegistrationEnabled() {
        return environment != null
                && environment.getProperty("placeprep.showcase.registration", Boolean.class, false)
                && "jdbc:h2:mem:placeprep_showcase".equals(environment.getProperty("spring.datasource.url"))
                && (environment.acceptsProfiles(Profiles.of("showcase & !mysql"))
                    || (environment.acceptsProfiles(Profiles.of("test & !mysql"))
                        && "127.0.0.1".equals(environment.getProperty("server.address"))));
    }

    public User login(String email, String password) {
        if (email == null || email.trim().isEmpty()) {
            throw new IllegalArgumentException("Email is required");
        }
        String cleanEmail = email.trim().toLowerCase();

        if (password == null || password.isBlank()) {
            throw new IllegalArgumentException("Invalid email or password");
        }

        User user = userRepository.findByEmail(cleanEmail)
                .orElseThrow(() -> new IllegalArgumentException("Invalid email or password"));
        String storedPassword = user.getPassword();
        boolean legacyPlaintext = storedPassword != null && !storedPassword.startsWith("$2") && storedPassword.equals(password);
        if (!legacyPlaintext && (storedPassword == null || !passwordEncoder.matches(password, storedPassword))) {
            throw new IllegalArgumentException("Invalid email or password");
        }
        if ("SUSPENDED".equalsIgnoreCase(user.getStatus())) {
            throw new IllegalArgumentException("Account is suspended. Please contact the administrator.");
        }
        if (legacyPlaintext) {
            user.setPassword(passwordEncoder.encode(password));
            userRepository.save(user);
        }
        return user;
    }

    @Transactional
    public void resetHodPassword(Long userId, String password) {
        if (password == null || password.isBlank() || password.length() < 8
                || password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("Enter a password with at least 8 characters and at most 72 UTF-8 bytes.");
        }
        User user = getUserById(userId);
        if (!"HOD".equalsIgnoreCase(user.getRole())) {
            throw new IllegalArgumentException("Select an HOD account.");
        }
        user.setPassword(passwordEncoder.encode(password));
        user.setResetPasswordToken(null);
        user.setResetPasswordExpiry(null);
    }

    public User getUserById(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("User not found with id: " + id));
    }

    @Transactional
    public User updateBatch(Long userId, String batch) {
        User user = getUserById(userId);
        user.setGraduationBatch(batch);
        user.setOnboardingCompleted(true);
        return userRepository.save(user);
    }

    public List<String> getSavedQuestionIds(Long userId) {
        User user = getUserById(userId);
        return user.getSavedQuestionIds() != null ? user.getSavedQuestionIds() : new ArrayList<>();
    }

    public boolean toggleSavedQuestion(Long userId, String questionId) {
        User user = getUserById(userId);
        List<String> list = user.getSavedQuestionIds();
        if (list == null) {
            list = new ArrayList<>();
        }
        boolean isSaved;
        if (list.contains(questionId)) {
            list.remove(questionId);
            isSaved = false;
        } else {
            list.add(questionId);
            isSaved = true;
        }
        user.setSavedQuestionIds(list);
        userRepository.save(user);
        return isSaved;
    }

    public boolean togglePracticedQuestion(Long userId, String questionId) {
        User user = getUserById(userId);
        List<String> list = user.getPracticedQuestionIds();
        if (list == null) {
            list = new ArrayList<>();
        }
        boolean isPracticed;
        if (list.contains(questionId)) {
            list.remove(questionId);
            isPracticed = false;
        } else {
            list.add(questionId);
            isPracticed = true;
        }
        user.setPracticedQuestionIds(list);
        userRepository.save(user);
        return isPracticed;
    }

    public boolean toggleRevisionQuestion(Long userId, String questionId) {
        User user = getUserById(userId);
        List<String> list = user.getRevisionQuestionIds();
        if (list == null) {
            list = new ArrayList<>();
        }
        boolean isRevision;
        if (list.contains(questionId)) {
            list.remove(questionId);
            isRevision = false;
        } else {
            list.add(questionId);
            isRevision = true;
        }
        user.setRevisionQuestionIds(list);
        userRepository.save(user);
        return isRevision;
    }

    public boolean toggleSavedCompany(Long userId, String companyId) {
        User user = getUserById(userId);
        List<String> list = user.getSavedCompanyIds();
        if (list == null) {
            list = new ArrayList<>();
        }
        boolean isSaved;
        if (list.contains(companyId)) {
            list.remove(companyId);
            isSaved = false;
        } else {
            list.add(companyId);
            isSaved = true;
        }
        user.setSavedCompanyIds(list);
        userRepository.save(user);
        return isSaved;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getDashboardData(Long userId) {
        User user = getUserById(userId);

        Map<String, Object> data = new HashMap<>();

        data.put("savedCount", user.getSavedQuestionIds().size());
        data.put("practicedCount", user.getPracticedQuestionIds().size());
        data.put("revisionCount", user.getRevisionQuestionIds().size());
        data.put("savedCompaniesCount", user.getSavedCompanyIds().size());

        Map<String, Object> userData = new HashMap<>();
        userData.put("id", user.getId());
        userData.put("name", user.getName());
        userData.put("email", user.getEmail());
        userData.put("college", user.getCollege());
        userData.put("branch", user.getBranch());
        userData.put("graduationBatch", user.getGraduationBatch());
        userData.put("role", user.getRole());
        userData.put("onboardingCompleted", user.isOnboardingCompleted());

        data.put("user", userData);

        return data;
    }

    @Transactional(readOnly = true)
    public List<User> getAllUsers(String role, String search) {
        List<User> all = userRepository.findAll();
        return all.stream()
                .filter(u -> role == null || role.trim().isEmpty() || role.equalsIgnoreCase(u.getRole()))
                .filter(u -> search == null || search.trim().isEmpty() ||
                        (u.getName() != null && u.getName().toLowerCase().contains(search.toLowerCase())) ||
                        (u.getEmail() != null && u.getEmail().toLowerCase().contains(search.toLowerCase())) ||
                        (u.getRollNumber() != null && u.getRollNumber().toLowerCase().contains(search.toLowerCase())))
                .toList();
    }

    @Transactional
    public User updateUserRole(Long userId, String newRole) {
        User user = getUserById(userId);
        if (newRole == null || newRole.trim().isEmpty()) {
            throw new IllegalArgumentException("Role cannot be empty");
        }
        user.setRole(newRole.trim().toLowerCase());
        return userRepository.save(user);
    }

    @Transactional
    public User updateUserStatus(Long userId, String newStatus) {
        User user = getUserById(userId);
        if (newStatus == null || newStatus.trim().isEmpty()) {
            throw new IllegalArgumentException("Status cannot be empty");
        }
        user.setStatus(newStatus.trim().toUpperCase());
        return userRepository.save(user);
    }

    public void deleteUser(Long userId) {
        User user = getUserById(userId);
        userRepository.delete(user);
    }

    public String generatePasswordResetToken(String email) {
        if (email == null || email.trim().isEmpty()) {
            throw new IllegalArgumentException("Email is required");
        }
        User user = userRepository.findByEmail(email.trim().toLowerCase())
                .orElseThrow(() -> new IllegalArgumentException("No user found with email: " + email));
        String token = java.util.UUID.randomUUID().toString();
        user.setResetPasswordToken(token);
        user.setResetPasswordExpiry(java.time.LocalDateTime.now().plusHours(2).toString());
        userRepository.save(user);
        return token;
    }

    public boolean resetPassword(String token, String newPassword) {
        if (token == null || newPassword == null || newPassword.trim().isEmpty()) {
            throw new IllegalArgumentException("Token and new password are required");
        }
        List<User> users = userRepository.findAll();
        for (User u : users) {
            if (token.equals(u.getResetPasswordToken())) {
                if (u.getResetPasswordExpiry() == null ||
                        !java.time.LocalDateTime.parse(u.getResetPasswordExpiry()).isAfter(java.time.LocalDateTime.now())) {
                    throw new IllegalArgumentException("Invalid or expired password reset token");
                }
                u.setPassword(passwordEncoder.encode(newPassword.trim()));
                u.setResetPasswordToken(null);
                u.setResetPasswordExpiry(null);
                userRepository.save(u);
                return true;
            }
        }
        throw new IllegalArgumentException("Invalid or expired password reset token");
    }

    public User getUserByEmail(String email) {
        if (email == null || email.trim().isEmpty()) {
            throw new IllegalArgumentException("Email is required");
        }
        return userRepository.findByEmail(email.trim().toLowerCase())
                .orElseThrow(() -> new IllegalArgumentException("User not found for email: " + email));
    }

    public String getUserFullProfile(String email) {
        if (email == null || email.trim().isEmpty()) {
            throw new IllegalArgumentException("Email is required");
        }
        String cleanEmail = email.trim().toLowerCase();
        User user = userRepository.findByEmail(cleanEmail)
                .orElseThrow(() -> new IllegalArgumentException("Register an account before using a profile."));
        return user.getFullProfileJson();
    }

    public User saveUserFullProfile(String email, String profileJson, Map<String, Object> basicFields) {
        if (email == null || email.trim().isEmpty()) {
            throw new IllegalArgumentException("Email is required");
        }
        String cleanEmail = email.trim().toLowerCase();
        User user = userRepository.findByEmail(cleanEmail)
                .orElseThrow(() -> new IllegalArgumentException("Register an account before using a profile."));
        user.setFullProfileJson(profileJson);
        if (basicFields != null) {
            if (basicFields.get("name") != null && !String.valueOf(basicFields.get("name")).trim().isEmpty()) {
                user.setName(String.valueOf(basicFields.get("name")).trim());
            }
            if (basicFields.get("phone") != null) {
                user.setPhone(String.valueOf(basicFields.get("phone")).trim());
            }
            if (basicFields.get("college") != null) {
                user.setCollege(String.valueOf(basicFields.get("college")).trim());
            }
            if (basicFields.get("branch") != null) {
                user.setBranch(String.valueOf(basicFields.get("branch")).trim());
            }
            if (basicFields.get("rollNumber") != null) {
                user.setRollNumber(String.valueOf(basicFields.get("rollNumber")).trim());
            }
            if (basicFields.get("graduationBatch") != null) {
                user.setGraduationBatch(String.valueOf(basicFields.get("graduationBatch")).trim());
            }
        }
        return userRepository.save(user);
    }

    public User saveOnboardingStep(String email, Integer step, Map<String, Object> stepData, boolean isCompleted) {
        String cleanEmail = email.trim().toLowerCase();
        User user = userRepository.findByEmail(cleanEmail)
                .orElseThrow(() -> new IllegalArgumentException("User not found with email: " + cleanEmail));

        com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        Map<String, Object> profile;
        try {
            if (user.getFullProfileJson() != null && !user.getFullProfileJson().trim().isEmpty()) {
                profile = mapper.readValue(user.getFullProfileJson(), new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {});
            } else {
                profile = new HashMap<>();
            }
        } catch (Exception e) {
            profile = new HashMap<>();
        }

        @SuppressWarnings("unchecked")
        Map<String, Object> basicDetails = (Map<String, Object>) profile.computeIfAbsent("basicDetails", k -> new HashMap<String, Object>());
        @SuppressWarnings("unchecked")
        Map<String, Object> educationDetails = (Map<String, Object>) profile.computeIfAbsent("educationDetails", k -> new HashMap<String, Object>());
        @SuppressWarnings("unchecked")
        Map<String, Object> documents = (Map<String, Object>) profile.computeIfAbsent("documents", k -> new HashMap<String, Object>());

        if (step == 1) {
            String option = String.valueOf(stepData.getOrDefault("option", "apply_job"));
            profile.put("onboardingOption", option);
            if (stepData.containsKey("passphrase")) {
                String pass = String.valueOf(stepData.get("passphrase")).trim();
                user.setPassphrase(pass);
                user.setPassphraseVerified(Boolean.parseBoolean(String.valueOf(stepData.getOrDefault("passphraseVerified", false))));
            }
        } else if (step == 2) {
            if (stepData.get("mobileNumber") != null) {
                user.setPhone(String.valueOf(stepData.get("mobileNumber")).trim());
                basicDetails.put("phone", user.getPhone());
            }
            if (stepData.get("alternateMobileNumber") != null) {
                user.setAlternatePhone(String.valueOf(stepData.get("alternateMobileNumber")).trim());
                basicDetails.put("alternatePhone", user.getAlternatePhone());
            }
            if (stepData.get("personalEmail") != null) {
                user.setPersonalEmail(String.valueOf(stepData.get("personalEmail")).trim());
                basicDetails.put("personalEmail", user.getPersonalEmail());
            }
            if (stepData.get("currentAddress") != null) {
                user.setCurrentAddress(String.valueOf(stepData.get("currentAddress")).trim());
                basicDetails.put("currentAddress", user.getCurrentAddress());
            }
            if (stepData.get("city") != null) {
                user.setCity(String.valueOf(stepData.get("city")).trim());
                basicDetails.put("city", user.getCity());
            }
            if (stepData.get("state") != null) {
                user.setState(String.valueOf(stepData.get("state")).trim());
                basicDetails.put("state", user.getState());
            }
            if (stepData.get("pincode") != null) {
                user.setPincode(String.valueOf(stepData.get("pincode")).trim());
                basicDetails.put("pincode", user.getPincode());
            }
        } else if (step == 3) {
            if (stepData.get("college") != null) {
                user.setCollege(String.valueOf(stepData.get("college")).trim());
                educationDetails.put("college", user.getCollege());
            }
            if (stepData.get("degree") != null) {
                user.setDegree(String.valueOf(stepData.get("degree")).trim());
                educationDetails.put("degree", user.getDegree());
            }
            if (stepData.get("branch") != null) {
                user.setBranch(String.valueOf(stepData.get("branch")).trim());
                educationDetails.put("branch", user.getBranch());
            }
            if (stepData.get("currentSemester") != null) {
                user.setCurrentSemester(String.valueOf(stepData.get("currentSemester")).trim());
                educationDetails.put("currentSemester", user.getCurrentSemester());
            }
            if (stepData.get("rollNumber") != null) {
                user.setRollNumber(String.valueOf(stepData.get("rollNumber")).trim());
                educationDetails.put("rollNumber", user.getRollNumber());
            }
            if (stepData.get("enrollmentNumber") != null) {
                user.setEnrollmentNumber(String.valueOf(stepData.get("enrollmentNumber")).trim());
                educationDetails.put("enrollmentNumber", user.getEnrollmentNumber());
            }
            if (stepData.get("cgpa") != null && !String.valueOf(stepData.get("cgpa")).trim().isEmpty()) {
                try {
                    user.setCgpa(Double.parseDouble(String.valueOf(stepData.get("cgpa")).trim()));
                    educationDetails.put("cgpa", user.getCgpa());
                } catch (Exception ignored) {}
            }
            if (stepData.get("educationStartYear") != null && !String.valueOf(stepData.get("educationStartYear")).trim().isEmpty()) {
                try {
                    user.setEducationStartYear(Integer.parseInt(String.valueOf(stepData.get("educationStartYear")).trim()));
                    educationDetails.put("educationStartYear", user.getEducationStartYear());
                } catch (Exception ignored) {}
            }
            if (stepData.get("expectedGraduationYear") != null && !String.valueOf(stepData.get("expectedGraduationYear")).trim().isEmpty()) {
                try {
                    user.setExpectedGraduationYear(Integer.parseInt(String.valueOf(stepData.get("expectedGraduationYear")).trim()));
                    educationDetails.put("expectedGraduationYear", user.getExpectedGraduationYear());
                } catch (Exception ignored) {}
            }
            if (stepData.get("graduationBatch") != null) {
                user.setGraduationBatch(String.valueOf(stepData.get("graduationBatch")).trim());
                educationDetails.put("graduationBatch", user.getGraduationBatch());
            }
        } else if (step == 4) {
            if (stepData.get("tenthSchool") != null) {
                user.setTenthSchool(String.valueOf(stepData.get("tenthSchool")).trim());
                educationDetails.put("tenthSchool", user.getTenthSchool());
            }
            if (stepData.get("tenthBoard") != null) {
                user.setTenthBoard(String.valueOf(stepData.get("tenthBoard")).trim());
                educationDetails.put("tenthBoard", user.getTenthBoard());
            }
            if (stepData.get("tenthYear") != null) {
                user.setTenthYear(String.valueOf(stepData.get("tenthYear")).trim());
                educationDetails.put("tenthYear", user.getTenthYear());
            }
            if (stepData.get("tenthPercentage") != null && !String.valueOf(stepData.get("tenthPercentage")).trim().isEmpty()) {
                try {
                    user.setTenthPercentage(Double.parseDouble(String.valueOf(stepData.get("tenthPercentage")).trim()));
                    educationDetails.put("tenthPercentage", user.getTenthPercentage());
                } catch (Exception ignored) {}
            }
            if (stepData.get("twelfthSchool") != null) {
                user.setTwelfthSchool(String.valueOf(stepData.get("twelfthSchool")).trim());
                educationDetails.put("twelfthSchool", user.getTwelfthSchool());
            }
            if (stepData.get("twelfthBoard") != null) {
                user.setTwelfthBoard(String.valueOf(stepData.get("twelfthBoard")).trim());
                educationDetails.put("twelfthBoard", user.getTwelfthBoard());
            }
            if (stepData.get("twelfthStream") != null) {
                user.setTwelfthStream(String.valueOf(stepData.get("twelfthStream")).trim());
                educationDetails.put("twelfthStream", user.getTwelfthStream());
            }
            if (stepData.get("twelfthYear") != null) {
                user.setTwelfthYear(String.valueOf(stepData.get("twelfthYear")).trim());
                educationDetails.put("twelfthYear", user.getTwelfthYear());
            }
            if (stepData.get("twelfthPercentage") != null && !String.valueOf(stepData.get("twelfthPercentage")).trim().isEmpty()) {
                try {
                    user.setTwelfthPercentage(Double.parseDouble(String.valueOf(stepData.get("twelfthPercentage")).trim()));
                    educationDetails.put("twelfthPercentage", user.getTwelfthPercentage());
                } catch (Exception ignored) {}
            }
        } else if (step == 5) {
            Object experiences = stepData.get("experiences");
            profile.put("workExperiences", experiences != null ? experiences : new ArrayList<>());
            profile.put("hasNoExperience", Boolean.parseBoolean(String.valueOf(stepData.getOrDefault("hasNoExperience", false))));
        } else if (step == 6) {
            if (stepData.get("profilePhotoUrl") != null) {
                user.setProfilePhotoUrl(String.valueOf(stepData.get("profilePhotoUrl")));
                documents.put("profilePhotoUrl", user.getProfilePhotoUrl());
            }
            if (stepData.get("resumeUrl") != null) {
                user.setResumeUrl(String.valueOf(stepData.get("resumeUrl")));
                documents.put("resumeUrl", user.getResumeUrl());
            }
            if (stepData.get("documents") instanceof Map) {
                @SuppressWarnings("unchecked")
                Map<String, Object> docsMap = (Map<String, Object>) stepData.get("documents");
                documents.putAll(docsMap);
            }
        }

        if (isCompleted || step >= 7) {
            user.setOnboardingCompleted(true);
            user.setOnboardingStatus("COMPLETED");
            user.setCurrentOnboardingStep(7);
            profile.put("onboardingCompleted", true);
            profile.put("onboardingCompletedAt", java.time.LocalDateTime.now().toString());
        } else {
            int nextStep = Math.max(user.getCurrentOnboardingStep() != null ? user.getCurrentOnboardingStep() : 1, step + 1);
            user.setCurrentOnboardingStep(nextStep);
            user.setOnboardingStatus("IN_PROGRESS");
        }

        try {
            user.setFullProfileJson(mapper.writeValueAsString(profile));
        } catch (Exception ignored) {}

        return userRepository.save(user);
    }

    public void attachUserDocument(String email, String documentType, String fileName, String fileUrl, String previewUrl) {
        String cleanEmail = email.trim().toLowerCase();
        userRepository.findByEmail(cleanEmail).ifPresent(user -> {
            com.fasterxml.jackson.databind.ObjectMapper mapper = new com.fasterxml.jackson.databind.ObjectMapper();
            try {
                Map<String, Object> profile;
                if (user.getFullProfileJson() != null && !user.getFullProfileJson().trim().isEmpty()) {
                    profile = mapper.readValue(user.getFullProfileJson(), new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() {});
                } else {
                    profile = new HashMap<>();
                }
                @SuppressWarnings("unchecked")
                Map<String, Object> documents = (Map<String, Object>) profile.computeIfAbsent("documents", k -> new HashMap<String, Object>());
                Map<String, Object> docMeta = new HashMap<>();
                docMeta.put("fileName", fileName);
                docMeta.put("fileUrl", fileUrl);
                if (previewUrl != null) docMeta.put("previewUrl", previewUrl);
                docMeta.put("uploadedAt", java.time.LocalDateTime.now().toString());

                documents.put(documentType, docMeta);

                if ("profilePhoto".equalsIgnoreCase(documentType)) {
                    user.setProfilePhotoUrl(previewUrl != null ? previewUrl : fileUrl);
                } else if ("resume".equalsIgnoreCase(documentType)) {
                    user.setResumeUrl(fileUrl);
                    documents.put("resumeFileName", fileName);
                    documents.put("resumeLastUpdated", java.time.LocalDateTime.now().toString());
                }

                user.setFullProfileJson(mapper.writeValueAsString(profile));
                userRepository.save(user);
            } catch (Exception ignored) {}
        });
    }

}
