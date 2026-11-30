package com.placeprep.service;
import com.placeprep.model.User;
import com.placeprep.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import java.lang.reflect.Proxy;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
class AttendanceCohortTest {
    @Test void sectionsAndSemestersNeverReuseAnotherCohortsStudents() {
        List<User> students = new ArrayList<>();
        for (String[] data : new String[][]{{"a@college.edu","A","6"},{"b@college.edu","B","6"},{"c@college.edu","A","4"}}) {
            User user = new User(); user.setEmail(data[0]); user.setName("Student"); user.setBranch("Artificial Intelligence and Data Science");
            user.setRole("student"); user.setSection(data[1]); user.setCurrentSemester(data[2]); students.add(user);
        }
        UserRepository repository = (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class[]{UserRepository.class}, (proxy,method,args) -> {
            if (method.getName().equals("findAll")) return students;
            throw new UnsupportedOperationException(method.getName());
        });
        AttendanceService service = new AttendanceService(); ReflectionTestUtils.setField(service,"userRepo",repository);
        assertEquals("a@college.edu", service.getClassRoster("AI&DS","6","A").getFirst().get("email"));
        assertEquals(1, service.getClassRoster("AI&DS","6","A").size());
        assertEquals("b@college.edu", service.getClassRoster("AI&DS","6","B").getFirst().get("email"));
        assertTrue(service.getClassRoster("AI&DS","6","C").isEmpty());
        assertTrue(service.getClassRoster("AI&DS","2","A").isEmpty());
        assertEquals("c@college.edu", service.getClassRoster("AI&DS","4","A").getFirst().get("email"));
    }
}
