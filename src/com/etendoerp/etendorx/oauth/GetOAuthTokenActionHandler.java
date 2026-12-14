package com.etendoerp.etendorx.oauth;

import java.util.Map;

import org.codehaus.jettison.json.JSONException;
import org.codehaus.jettison.json.JSONObject;
import org.openbravo.base.exception.OBException;
import org.openbravo.client.kernel.BaseActionHandler;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Answers the Google Drive access token of the current user, as the {@link GetOAuthToken} servlet does for Classic.
 *
 * <p>The New UI calls Classic through the kernel action handlers, which carry its session; a plain Classic servlet
 * is not reachable from it. The ApproveGoogleDoc process of the New UI asks for the token here before it opens the
 * Google picker. The answer is the servlet's: {@code {"accessToken": "<token>"}}, or {@code {"error": "Failed to
 * retrieve token"}} when the user has no token or it cannot be refreshed.</p>
 */
public class GetOAuthTokenActionHandler extends BaseActionHandler {

  private static final Logger log = LoggerFactory.getLogger(GetOAuthTokenActionHandler.class);

  /**
   * Reads the access token of the current user.
   *
   * @param parameters the request parameters (not used)
   * @param content    the request body (not used)
   * @return the access token, or the error
   */
  @Override
  protected JSONObject execute(Map<String, Object> parameters, String content) {
    try {
      return readToken();
    } catch (JSONException e) {
      throw new OBException(e);
    }
  }

  /**
   * Builds the answer with the access token of the current user.
   *
   * @return the access token, or the error when it cannot be read or refreshed
   * @throws JSONException if the answer cannot be built
   */
  private static JSONObject readToken() throws JSONException {
    JSONObject result = new JSONObject();
    try {
      result.put(GetOAuthToken.ACCESS_TOKEN, GetOAuthToken.currentUserAccessToken());
    } catch (RuntimeException e) {
      // As the servlet: any failure to read or refresh the token answers the same error.
      log.error("Error retrieving token data: ", e);
      result.put(GetOAuthToken.ERROR, GetOAuthToken.TOKEN_ERROR);
    }
    return result;
  }
}
