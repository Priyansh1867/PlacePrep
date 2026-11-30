package com.placeprep.service;
import com.placeprep.model.User;
import com.placeprep.repository.UserRepository;
import org.junit.jupiter.api.Test;
import java.lang.reflect.Proxy;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
class BulkStudentRegistrationTest {
    @Test void importedPasswordUsesCapitalizedFirstName() {
        assertEquals("Priyansh@jecrc", UserService.initialStudentPassword("priyansh jain"));
        assertEquals("Ananya@jecrc", UserService.initialStudentPassword("  ANANYA Sharma "));
    }

    @Test void studentCanChangePasswordOnlyWithCorrectCurrentPassword() {
        var encoder = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder();
        User student = new User(); student.setPassword(encoder.encode("Priyansh@jecrc"));
        UserRepository repository = (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class[]{UserRepository.class}, (proxy,method,args) -> {
            if (method.getName().equals("findByEmail")) return Optional.of(student);
            throw new UnsupportedOperationException(method.getName());
        });
        UserService service = new UserService(repository);
        assertThrows(IllegalArgumentException.class, () -> service.changePassword("student@college.edu", "wrong", "NewPassword123"));
        service.changePassword("student@college.edu", "Priyansh@jecrc", "NewPassword123");
        assertTrue(encoder.matches("NewPassword123",student.getPassword()));
        assertFalse(encoder.matches("Priyansh@jecrc",student.getPassword()));
    }
    @Test void importPersistsSupportedFieldsAndForcesStudentRole() {
        List<User> saved = new ArrayList<>();
        UserRepository repository = (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class[]{UserRepository.class}, (proxy, method, args) -> switch(method.getName()) {
            case "findAll" -> List.of();
            case "findByEmail" -> throw new AssertionError("Bulk import must not issue per-row email queries");
            case "saveAll" -> { for (Object value : (Iterable<?>) args[0]) saved.add((User) value); yield new ArrayList<>(saved); }
            default -> throw new UnsupportedOperationException(method.getName());
        });
        Map<String,Object> row = new HashMap<>(Map.of("name", "New Student", "email", "new@college.edu", "rollNumber", "R900", "branch", "CSE", "graduationBatch", "2027", "cgpa", 8.2, "role", "admin", "phone", "9876543210", "tenthPercentage", 92));
        row.put("registrationNumber", "REG900"); row.put("twelfthPercentage", 88);
        UserService service = new UserService(repository);
        assertEquals(1, service.bulkRegisterStudents(List.of(row)).get("importedCount"));
        assertTrue(new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder().matches("New@jecrc", saved.getFirst().getPassword()));
        assertEquals("student", saved.getFirst().getRole()); assertEquals("9876543210", saved.getFirst().getPhone());
        assertEquals(92.0, saved.getFirst().getTenthPercentage()); assertEquals(88.0, saved.getFirst().getTwelfthPercentage());
        assertTrue(saved.getFirst().getFullProfileJson().contains("REG900"));
        saved.clear();
        assertThrows(IllegalArgumentException.class, () -> service.bulkRegisterStudents(List.of(row, row)));
        assertTrue(saved.isEmpty(), "Validate whole batch before persisting any row");
    }
}
