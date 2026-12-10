package com.etendoerp.etendorx.utils;

/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance
 * with the License.
 * You may obtain a copy of the License at
 * https://github.com/etendosoftware/etendo_core/blob/main/legal/Etendo_license.txt
 * Software distributed under the License is distributed on an
 * "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or
 * implied. See the License for the specific language governing rights
 * and limitations under the License.
 * All portions are Copyright (C) 2021-2026 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;

import org.hibernate.criterion.Criterion;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.openbravo.dal.service.OBCriteria;
import org.openbravo.dal.service.OBDal;
import org.openbravo.model.ad.datamodel.Column;
import org.openbravo.model.ad.datamodel.Table;
import org.openbravo.model.ad.ui.Tab;

/**
 * Tests for {@link DataSourceUtils#getAdColumnList(Tab)}.
 * <p>
 * The tab's table can be the instance cached by {@code ApplicationDictionaryCachedStructures}.
 * Refreshing it cascades to the cached columns and corrupts the shared cache under concurrent
 * headless requests (CSP-1219), so the columns must be queried instead.
 */
class DataSourceUtilsAdColumnListTest {

  private MockedStatic<OBDal> obDalMock;
  private OBDal mockDal;
  private OBCriteria<Column> criteria;

  /**
   * Mocks OBDal and the criteria it creates for {@link Column}.
   */
  @BeforeEach
  @SuppressWarnings("unchecked")
  void setUp() {
    mockDal = mock(OBDal.class);
    obDalMock = mockStatic(OBDal.class);
    obDalMock.when(OBDal::getInstance).thenReturn(mockDal);
    criteria = mock(OBCriteria.class);
    when(mockDal.createCriteria(Column.class)).thenReturn(criteria);
  }

  /**
   * Closes the static OBDal mock.
   */
  @AfterEach
  void tearDown() {
    obDalMock.close();
  }

  /**
   * The columns come from a query in the current session and the (possibly cached) table is never
   * refreshed nor navigated.
   */
  @Test
  void returnsQueriedColumnsWithoutRefreshingTheTable() {
    Table table = mock(Table.class);
    when(table.getId()).thenReturn("TABLE_ID");
    Tab tab = mock(Tab.class);
    when(tab.getTable()).thenReturn(table);
    List<Column> columns = List.of(mock(Column.class));
    when(criteria.list()).thenReturn(columns);

    List<Column> result = DataSourceUtils.getAdColumnList(tab);

    assertSame(columns, result);
    verify(criteria).add(any(Criterion.class));
    verify(criteria).setFilterOnActive(false);
    verify(mockDal, never()).refresh(any());
    verify(table, never()).getADColumnList();
  }
}
