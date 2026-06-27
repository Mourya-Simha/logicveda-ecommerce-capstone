import { PipeTransform, Injectable, BadRequestException } from '@nestjs/common';

@Injectable()
export class ParseDatePipe implements PipeTransform {
  transform(value: any): Date | null {
    if (!value) return null;
    if (value instanceof Date) return value;
    if (typeof value !== 'string') {
      throw new BadRequestException('Invalid date format. Use DD/MM/YYYY.');
    }
    
    try {
      const [day, month, year] = value.split('/').map(Number);
      const date = new Date(year, month - 1, day);

      if (isNaN(date.getTime())) {
        throw new BadRequestException('Invalid date format. Use DD/MM/YYYY.');
      }

      return date;
    } catch {
      throw new BadRequestException('Invalid date format. Use DD/MM/YYYY.');
    }
  }
}
