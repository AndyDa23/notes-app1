import {
  BadRequestException,
  Body,
  Controller,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import * as bcrypt from 'bcryptjs';
import { createToken } from './auth';
import { DbService } from './db.service';

@Controller('auth')
@UseGuards(ThrottlerGuard)
export class AuthController {
  constructor(private db: DbService) {}

  @Post('register')
  async register(
    @Body() body: { username: string; password: string },
  ) {
    if (!body.username || !body.password) {
      throw new BadRequestException(
        'Completează utilizatorul și parola',
      );
    }

    // Varianta 2: parola minim 10 caractere
    if (body.password.length < 10) {
      throw new BadRequestException(
        'Parola trebuie să aibă minim 10 caractere',
      );
    }

    // Varianta 2: parola nu poate fi egală cu username
    if (body.password === body.username) {
      throw new BadRequestException(
        'Parola nu poate fi egală cu numele de utilizator',
      );
    }

    try {
      const hash = await bcrypt.hash(body.password, 10);

      const result = await this.db.query(
        `INSERT INTO users (username, password)
         VALUES ($1, $2)
         RETURNING id, username`,
        [
          body.username,
          hash,
        ],
      );

      const user = result.rows[0];

      return {
        token: createToken(user),
        username: user.username,
      };

    } catch (err) {
      console.error(err);

      throw new BadRequestException(
        'Utilizatorul există deja',
      );
    }
  }


  @Throttle({
    default: {
      limit: 5,
      ttl: 60000,
    },
  })
  @Post('login')
  async login(
    @Body() body: { username: string; password: string },
  ) {

    if (!body.username || !body.password) {
      throw new BadRequestException(
        'Completează utilizatorul și parola',
      );
    }


    try {

      const result = await this.db.query(
        'SELECT id, username, password FROM users WHERE username = $1',
        [
          body.username,
        ],
      );


      const user = result.rows[0];


      if (
        !user ||
        !(await bcrypt.compare(body.password, user.password))
      ) {
        throw new UnauthorizedException(
          'Utilizator sau parolă greșită',
        );
      }


      return {
        token: createToken(user),
        username: user.username,
      };


    } catch (err) {

      console.error(err);


      if (err instanceof UnauthorizedException) {
        throw err;
      }


      throw new BadRequestException(
        'Internal server error',
      );
    }
  }
}
