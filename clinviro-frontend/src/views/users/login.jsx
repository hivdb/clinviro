/**
 * ClinViro
 * Copyright (C) 2017 Stanford HIVDB team.
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.

 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.

 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

import React from 'react';
import {Row, Col} from '../fragments/grid';

import {loginUser} from '../../mutations';
import {isAuthenticated, setAuthenticated} from '../../utils/session';
import {Form, TextInput, FormButtons} from '../fragments/forms';

export default class LoginUser extends React.Component {

  constructor() {
    super(...arguments);
    this.state = {
      email: '',
      password: '',
      error_messages: []
    };
  }

  handleChange(attr) {
    return val => {
      const newState = {};
      newState[attr] = val;
      this.setState(newState);
    };
  }

  openRequestedPage() {
    const {router, match: {location: {query: {r, q}}}} = this.props;
    router.push({pathname: r || '/', search: q});
  }

  componentDidMount() {
    if (isAuthenticated()) {
      this.openRequestedPage();
    }
  }

  async handleSubmit(e) {
    e.preventDefault();
    const {email, password} = this.state;
    const {userAuthenticated} = await loginUser({email, password});
    setAuthenticated(userAuthenticated);
    if (userAuthenticated) {
      this.openRequestedPage();
    }
    else {
      this.setState({error_messages: [{
        text: 'incorrect email or password',
        level: 'error'
      }]});
    }
  }

  render() {
    const {email, password, error_messages} = this.state;
    return <div>
      <Row><Col sm={12}>
        <h1>Sign in</h1>
        <p>Please sign in to access this website.</p>
      </Col></Row>
      <Row>
        <Col sm={12} md={7}>
          <Form
            onSubmit={this.handleSubmit.bind(this)}>
            <TextInput
              name="email" type="email" value={email}
              onChange={this.handleChange("email")} />
            <TextInput
              messages={error_messages}
              name="password" type="password" value={password}
              onChange={this.handleChange("password")} />
            <FormButtons
              submitText="Sign in"
              showSubmit
              showReset={false} />
          </Form>
        </Col>
        <Col sm={12} md={5} />
      </Row>
    </div>;
  }

}
