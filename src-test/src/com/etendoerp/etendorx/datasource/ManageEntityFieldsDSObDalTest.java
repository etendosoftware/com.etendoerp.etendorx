/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance with
 * the License.
 * You may obtain a copy of the License at
 * https://github.com/etendosoftware/etendo_core/blob/main/legal/Etendo_license.txt
 * Software distributed under the License is distributed on an
 * "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or
 * implied. See the License for the specific language governing rights
 * and limitations under the License.
 * All portions are Copyright © 2021–2026 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */
package com.etendoerp.etendorx.datasource;

import static org.junit.jupiter.api.Assumptions.assumeFalse;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.apache.commons.lang3.StringUtils;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.openbravo.base.provider.OBProvider;
import org.openbravo.base.secureApp.VariablesSecureApp;
import org.openbravo.base.weld.test.WeldBaseTest;
import org.openbravo.client.kernel.RequestContext;
import org.openbravo.dal.core.OBContext;
import org.openbravo.dal.service.OBDal;
import org.openbravo.model.ad.datamodel.Table;
import org.openbravo.test.base.TestConstants;

import com.etendoerp.etendorx.TestUtils;
import com.etendoerp.etendorx.data.ETRXEntityField;
import com.etendoerp.etendorx.data.ETRXProjection;
import com.etendoerp.etendorx.data.ETRXProjectionEntity;

/**
 * Test class for managing entity fields using OBDal in the Etendo ERP system.
 */
public class ManageEntityFieldsDSObDalTest extends WeldBaseTest {

  /**
   * Sets up the test environment.
   *
   * @throws Exception
   *     if an error occurs during setup
   */
  @Override
  @BeforeEach
  public void setUp() throws Exception {
    super.setUp();

    assumeFalse(TestUtils.isOracle(), "Skipped on Oracle DB");

    OBContext.setOBContext(TestConstants.Users.SYSTEM, TestConstants.Roles.SYS_ADMIN,
        TestConstants.Clients.SYSTEM, TestConstants.Orgs.MAIN);
    VariablesSecureApp vars = new VariablesSecureApp(OBContext.getOBContext().getUser().getId(),
        OBContext.getOBContext().getCurrentClient().getId(),
        OBContext.getOBContext().getCurrentOrganization().getId());
    RequestContext.get().setVariableSecureApp(vars);
  }


  // Fetch entity field data with filtering and sorting applied, without clonning
  @Test
  public void test_fetch_entity() {
    // Given
    ManageEntityFieldsDS dataSource = new ManageEntityFieldsDS();
    Map<String, String> parameters = new HashMap<>();

    ETRXProjection newProj = OBProvider.getInstance().get(ETRXProjection.class);
    newProj.setNewOBObject(true);
    newProj.setName("testProj");
    org.openbravo.model.ad.module.Module rxModule = OBDal.getInstance().get(org.openbravo.model.ad.module.Module.class,
        "BC7B2F721FD249F5A360C6AAD2A7EBF7");
    newProj.setModule(rxModule);
    newProj.setActive(true);
    OBDal.getInstance().save(newProj);

    ETRXProjectionEntity newProjEntity = OBProvider.getInstance().get(ETRXProjectionEntity.class);
    newProjEntity.setNewOBObject(true);
    newProjEntity.setProjection(newProj);
    newProjEntity.setTableEntity(OBDal.getInstance().get(Table.class, "259"));
    newProjEntity.setName("TESTPROJ - Order - Read");
    newProjEntity.setActive(true);
    newProjEntity.setMappingType("R");
    newProjEntity.setRestEndPoint(true);
    newProjEntity.setExternalName("Order");
    OBDal.getInstance().save(newProjEntity);

    ETRXEntityField newFieldProjection = OBProvider.getInstance().get(ETRXEntityField.class);
    newFieldProjection.setNewOBObject(true);
    newFieldProjection.setEtrxProjectionEntity(newProjEntity);
    newFieldProjection.setLine(10L);
    newFieldProjection.setName("id");
    newFieldProjection.setActive(true);
    newFieldProjection.setProperty("id");
    newFieldProjection.setFieldMapping("DM");
    newFieldProjection.isMandatory();
    newFieldProjection.setModule(newProj.getModule());
    OBDal.getInstance().save(newFieldProjection);

    OBDal.getInstance().flush();
    parameters.put("@ETRX_Projection_Entity.id@", newProjEntity.getId());
    parameters.put("_sortBy", "line");
    parameters.put("criteria",
        "{\"fieldName\":\"name\",\"operator\":\"iContains\",\"value\":\"e\",\"_constructor\":\"AdvancedCriteria\"}");

    // When
    List<Map<String, Object>> result = dataSource.getData(parameters, 0, 100);

    // Then
    assertFalse(result.isEmpty());
    assertTrue(result.stream().allMatch(
        item ->
            StringUtils.equalsIgnoreCase(item.get("id").toString(), "id")
                || StringUtils.containsIgnoreCase(item.get("name").toString(), "e")));


    //When
    result = dataSource.getConstantValueFilterData(newProjEntity);
    assertTrue(result.isEmpty());

    //When
    result = dataSource.getProjectionEntityRelatedFilterData(newProjEntity);
    assertTrue(result.isEmpty());

    //When
    result = dataSource.getJavaMappingFilterData(newProjEntity);
    assertTrue(result.isEmpty());


    //CleanUp
    OBDal.getInstance().remove(newFieldProjection);
    OBDal.getInstance().remove(newProjEntity);
    OBDal.getInstance().remove(newProj);
    OBDal.getInstance().flush();
  }
}
