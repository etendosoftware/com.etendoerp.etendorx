package com.etendoerp.etendorx.oauth;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.when;

import java.util.Collections;

import org.codehaus.jettison.json.JSONObject;
import org.hibernate.criterion.Criterion;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.openbravo.base.exception.OBException;
import org.openbravo.dal.core.OBContext;
import org.openbravo.dal.service.OBCriteria;
import org.openbravo.dal.service.OBDal;
import org.openbravo.erpCommon.utility.SystemInfo;
import org.openbravo.model.ad.access.User;

import com.etendoerp.etendorx.data.ETRXTokenInfo;
import com.etendoerp.etendorx.utils.GoogleServiceUtil;

/**
 * Tests {@link GetOAuthTokenActionHandler}: it answers the access token of the current user as the
 * {@link GetOAuthToken} servlet does, and the servlet's error when there is none or it cannot be refreshed.
 */
class GetOAuthTokenActionHandlerTest {

  private static final String VALID_TOKEN = "valid-token";

  private MockedStatic<OBDal> obDalMockedStatic;
  private MockedStatic<OBContext> obContextMockedStatic;
  private MockedStatic<SystemInfo> systemInfoMockedStatic;
  private MockedStatic<GoogleServiceUtil> googleServiceUtilMockedStatic;
  private OBCriteria<ETRXTokenInfo> criteria;

  /**
   * Mocks the DAL criteria that finds the token of the current user and the system identifier.
   *
   * @throws Exception if the system identifier mock cannot be set
   */
  @BeforeEach
  @SuppressWarnings("unchecked")
  void setUp() throws Exception {
    obDalMockedStatic = mockStatic(OBDal.class);
    obContextMockedStatic = mockStatic(OBContext.class);
    systemInfoMockedStatic = mockStatic(SystemInfo.class);
    googleServiceUtilMockedStatic = mockStatic(GoogleServiceUtil.class);

    OBDal obDal = mock(OBDal.class);
    obDalMockedStatic.when(OBDal::getInstance).thenReturn(obDal);
    criteria = mock(OBCriteria.class);
    when(obDal.createCriteria(ETRXTokenInfo.class)).thenReturn(criteria);
    when(criteria.add(any(Criterion.class))).thenReturn(criteria);
    when(criteria.setMaxResults(1)).thenReturn(criteria);
    OBContext context = mock(OBContext.class);
    obContextMockedStatic.when(OBContext::getOBContext).thenReturn(context);
    when(context.getUser()).thenReturn(mock(User.class));
    systemInfoMockedStatic.when(SystemInfo::getSystemIdentifier).thenReturn("system-id");
  }

  /** Closes the static mocks. */
  @AfterEach
  void tearDown() {
    obDalMockedStatic.close();
    obContextMockedStatic.close();
    systemInfoMockedStatic.close();
    googleServiceUtilMockedStatic.close();
  }

  /**
   * The valid token of the user is answered under {@code accessToken}.
   *
   * @throws Exception if the answer cannot be read
   */
  @Test
  void answersTheAccessTokenOfTheUser() throws Exception {
    when(criteria.uniqueResult()).thenReturn(mock(ETRXTokenInfo.class));
    ETRXTokenInfo validToken = mock(ETRXTokenInfo.class);
    when(validToken.getToken()).thenReturn(VALID_TOKEN);
    googleServiceUtilMockedStatic.when(() -> GoogleServiceUtil.getValidAccessTokenOrRefresh(any(), anyString()))
        .thenReturn(validToken);

    JSONObject result = new GetOAuthTokenActionHandler().execute(Collections.emptyMap(), "{}");

    assertEquals(VALID_TOKEN, result.getString(GetOAuthToken.ACCESS_TOKEN));
  }

  /**
   * A user without a Google Drive token gets the servlet's error.
   *
   * @throws Exception if the answer cannot be read
   */
  @Test
  void answersTheErrorWhenTheUserHasNoToken() throws Exception {
    when(criteria.uniqueResult()).thenReturn(null);

    JSONObject result = new GetOAuthTokenActionHandler().execute(Collections.emptyMap(), "{}");

    assertEquals(GetOAuthToken.TOKEN_ERROR, result.getString(GetOAuthToken.ERROR));
    assertFalse(result.has(GetOAuthToken.ACCESS_TOKEN));
  }

  /**
   * A token that cannot be refreshed gets the same error.
   *
   * @throws Exception if the answer cannot be read
   */
  @Test
  void answersTheErrorWhenTheTokenCannotBeRefreshed() throws Exception {
    when(criteria.uniqueResult()).thenReturn(mock(ETRXTokenInfo.class));
    googleServiceUtilMockedStatic.when(() -> GoogleServiceUtil.getValidAccessTokenOrRefresh(any(), anyString()))
        .thenThrow(new OBException("refresh failed"));

    JSONObject result = new GetOAuthTokenActionHandler().execute(Collections.emptyMap(), "{}");

    assertEquals(GetOAuthToken.TOKEN_ERROR, result.getString(GetOAuthToken.ERROR));
  }
}
